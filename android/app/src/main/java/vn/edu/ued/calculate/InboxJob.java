package vn.edu.ued.calculate;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Mỗi giờ hỏi máy chủ xem thầy cô hoặc Nhà trường có trả lời không, kể cả khi app đang đóng.
 * Trang web đưa địa chỉ, phiên đăng nhập và danh sách tin đã biết; đăng xuất thì lịch này bị hủy.
 */
public class InboxJob extends JobService {

    static final int JOB_ID = 4116;
    static final String EXTRA_URL = "hub_url";
    private static final String STORE = "inbox";
    private static final String CONFIG = "config";
    private static final String SEEN = "seen";
    private static final String CHANNEL = "hub-tin";
    private static final int MAX_BYTES = 512 * 1024;

    private volatile Thread worker;

    static void configure(Context context, String json) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        SharedPreferences store = context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
        try {
            if (json == null || json.isEmpty()) throw new JSONException("tắt");
            JSONObject config = new JSONObject(json);
            Set<String> seen = new HashSet<>(store.getStringSet(SEEN, new HashSet<>()));
            JSONArray known = config.getJSONArray("seen");
            for (int i = 0; i < known.length(); i++) seen.add(known.getString(i));
            store.edit().putString(CONFIG, json).putStringSet(SEEN, seen).apply();
        } catch (JSONException e) {
            store.edit().clear().apply();
            jobs.cancel(JOB_ID);
            return;
        }
        // Đặt lại một lịch đang chạy sẽ đếm lại từ đầu, mở app liên tục thì không bao giờ tới lượt.
        if (jobs.getPendingJob(JOB_ID) != null) return;
        jobs.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(context, InboxJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(TimeUnit.HOURS.toMillis(1))
            .setPersisted(true)
            .build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            try {
                check();
            } catch (IOException | JSONException | RuntimeException e) {
                Log.w("InboxJob", "Chưa hỏi được máy chủ", e);
            }
            jobFinished(params, false);
        });
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return false;
    }

    private void check() throws IOException, JSONException {
        SharedPreferences store = getSharedPreferences(STORE, MODE_PRIVATE);
        String raw = store.getString(CONFIG, "");
        if (raw.isEmpty()) return;
        JSONObject config = new JSONObject(raw);
        if (quiet(config.optString("quietFrom"), config.optString("quietTo"))) return;
        String answer = fetch(config.getString("url"), config.getString("token"));
        if (answer == null) return;
        JSONObject data = new JSONObject(answer);
        // Phiên đã hết hạn: máy chủ trả lời như với khách, thôi hỏi tới khi đăng nhập lại.
        if (!data.optBoolean("signed")) {
            configure(this, "");
            return;
        }
        Set<String> seen = store.getStringSet(SEEN, new HashSet<>());
        Set<String> now = new HashSet<>();
        List<JSONObject> fresh = new ArrayList<>();
        JSONArray events = data.getJSONArray("events");
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.getJSONObject(i);
            now.add(event.getString("id"));
            if (!seen.contains(event.getString("id"))) fresh.add(event);
        }
        // Vừa đăng xuất trong lúc hỏi thì bỏ kết quả.
        if (!raw.equals(store.getString(CONFIG, ""))) return;
        store.edit().putStringSet(SEEN, now).apply();
        if (fresh.isEmpty()) return;
        if (fresh.size() <= 3) for (JSONObject e : fresh) show(e.getString("id").hashCode(), e.getString("title"), e.optString("body"), e.optString("url"));
        else show(JOB_ID, "Có " + fresh.size() + " tin mới từ thầy cô và Nhà trường", fresh.get(0).getString("title"), "#inbox");
    }

    private static boolean quiet(String from, String to) {
        if (from.isEmpty() || to.isEmpty() || from.equals(to)) return false;
        LocalTime a = LocalTime.parse(from), b = LocalTime.parse(to), now = LocalTime.now();
        return a.isBefore(b) ? !now.isBefore(a) && now.isBefore(b) : !now.isBefore(a) || now.isBefore(b);
    }

    private static String fetch(String url, String token) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        try {
            http.setConnectTimeout(20000);
            http.setReadTimeout(40000);
            http.setInstanceFollowRedirects(false);
            http.setRequestProperty("X-Hub-Session", token);
            if (http.getResponseCode() != 200) return null;
            try (InputStream in = http.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] part = new byte[8192];
                for (int n; (n = in.read(part)) > 0; ) {
                    out.write(part, 0, n);
                    if (out.size() > MAX_BYTES) return null;
                }
                return out.toString("UTF-8");
            }
        } finally {
            http.disconnect();
        }
    }

    private void show(int id, String title, String body, String url) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Thầy cô và Nhà trường", NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(this, MainActivity.class).setAction("hub." + id).putExtra(EXTRA_URL, url);
        manager.notify("tin", id, new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_hub)
            .setColor(0xFF2455D6)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .build());
    }
}
