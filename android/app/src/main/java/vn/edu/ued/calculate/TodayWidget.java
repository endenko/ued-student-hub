package vn.edu.ued.calculate;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Ô "Lịch hôm nay" trên màn hình chính. App ghi sẵn 14 ngày tới, ô này tự chọn ngày để hiện nên không cần mở app. */
public class TodayWidget extends AppWidgetProvider {

    private static final String STORE = "widget";
    private static final String DAYS = "days";
    private static final String[] WEEKDAYS = { "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật" };
    private static final int[][] ROWS = {
        { R.id.row1, R.id.time1, R.id.title1, R.id.place1 },
        { R.id.row2, R.id.time2, R.id.title2, R.id.place2 },
        { R.id.row3, R.id.time3, R.id.title3, R.id.place3 },
    };

    static void save(Context context, String days) {
        context.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(DAYS, days).apply();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        draw(context, manager, manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class)));
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context, manager, ids);
    }

    private static void draw(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        String days = context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(DAYS, "[]");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.today_widget);
        fill(views, days);
        Intent open = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(ids, views);
    }

    private static void fill(RemoteViews views, String json) {
        LocalDate today = LocalDate.now();
        String now = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm"));
        String heading = name(today, today);
        String note = "Không có lịch trong hai tuần tới. Chạm để mở app.";
        List<JSONObject> shown = new ArrayList<>();
        int more = 0;
        try {
            JSONArray days = new JSONArray(json);
            for (int i = 0; i < days.length() && shown.isEmpty(); i++) {
                JSONObject day = days.getJSONObject(i);
                LocalDate date = LocalDate.parse(day.getString("date"));
                if (date.isBefore(today)) continue;
                JSONArray items = day.getJSONArray("items");
                for (int j = 0; j < items.length(); j++) {
                    JSONObject item = items.getJSONObject(j);
                    // Việc đã qua giờ thì nhường chỗ cho việc kế tiếp.
                    String end = item.optString("end");
                    if (date.equals(today) && !end.isEmpty() && end.compareTo(now) <= 0) continue;
                    if (shown.size() < ROWS.length) shown.add(item);
                    else more++;
                }
                if (!shown.isEmpty()) heading = name(date, today);
            }
        } catch (JSONException | java.time.DateTimeException e) {
            shown.clear();
            note = "Mở app để cập nhật lịch.";
        }
        views.setTextViewText(R.id.heading, heading);
        for (int i = 0; i < ROWS.length; i++) {
            boolean used = i < shown.size();
            views.setViewVisibility(ROWS[i][0], used ? View.VISIBLE : View.GONE);
            if (!used) continue;
            JSONObject item = shown.get(i);
            views.setTextViewText(ROWS[i][1], item.optString("time"));
            views.setTextViewText(ROWS[i][2], item.optString("title"));
            views.setTextViewText(ROWS[i][3], item.optString("place"));
        }
        views.setTextViewText(R.id.note, shown.isEmpty() ? note : more > 0 ? "và " + more + " việc nữa" : "");
        views.setViewVisibility(R.id.note, shown.isEmpty() || more > 0 ? View.VISIBLE : View.GONE);
    }

    private static String name(LocalDate date, LocalDate today) {
        String day = WEEKDAYS[date.getDayOfWeek().getValue() - 1] + " " + date.getDayOfMonth() + "/" + date.getMonthValue();
        return date.equals(today) ? "Hôm nay, " + day : date.equals(today.plusDays(1)) ? "Ngày mai, " + day : day;
    }
}
