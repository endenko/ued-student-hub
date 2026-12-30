package vn.edu.ued.calculate;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Những việc WebView không tự làm được: in A4 hoặc lưu PDF, lưu tệp vào Tải về, chia sẻ sang app khác, ô lịch trên màn hình chính. */
@CapacitorPlugin(name = "UedNativeBridge")
public class NativeBridge extends Plugin {

    private Activity activity;
    private WebView web;

    /** Capacitor gọi hàm này trước khi nạp trang, nên trang thấy window.UedNative ngay từ đầu. */
    @Override
    public void load() {
        activity = getActivity();
        web = getBridge().getWebView();
        web.addJavascriptInterface(this, "UedNative");
    }

    @JavascriptInterface
    public void print(String title) {
        String job = title == null || title.isEmpty() ? "UED Student Hub" : title;
        activity.runOnUiThread(() -> {
            PrintManager manager = (PrintManager) activity.getSystemService(Activity.PRINT_SERVICE);
            PrintAttributes a4 = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
            manager.print(job, web.createPrintDocumentAdapter(job), a4);
        });
    }

    @JavascriptInterface
    public void share(String title, String text) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        activity.runOnUiThread(() -> activity.startActivity(Intent.createChooser(send, title)));
    }

    @JavascriptInterface
    public void setWidget(String days) {
        TodayWidget.save(activity.getApplicationContext(), days);
    }

    /** Chuỗi rỗng nghĩa là thôi hỏi máy chủ khi app đóng. */
    @JavascriptInterface
    public void watchInbox(String config) {
        InboxJob.configure(activity.getApplicationContext(), config);
    }

    /** Nơi cần mở khi app được mở từ một tin báo, chỉ trả một lần. */
    @JavascriptInterface
    public String takeUrl() {
        Intent intent = activity.getIntent();
        if (intent == null) return "";
        if (Intent.ACTION_SEND.equals(intent.getAction())) return takeShared(intent);
        String url = intent.getStringExtra(InboxJob.EXTRA_URL);
        if (url == null) return "";
        intent.removeExtra(InboxJob.EXTRA_URL);
        return url.startsWith("#") ? url : "";
    }

    /** Chữ được chia sẻ từ app khác. Mở lại app từ danh sách gần đây thì Android đưa lại ý định cũ, phải bỏ qua. */
    private static String takeShared(Intent intent) {
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_TEXT);
        if (text == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return "";
        String safe = text.length() > 4000 ? text.toString().substring(0, 4000) : text.toString();
        return "#quick?text=" + Uri.encode(safe);
    }

    /** Hiện hộp hỏi thêm ô lịch vào màn hình chính. Trả false khi màn hình chính của máy không hỗ trợ. */
    @JavascriptInterface
    public boolean pinWidget() {
        AppWidgetManager manager = AppWidgetManager.getInstance(activity);
        return manager.isRequestPinAppWidgetSupported() && manager.requestPinAppWidget(new ComponentName(activity, TodayWidget.class), null, null);
    }

    @JavascriptInterface
    public void saveFile(String name, String mime, String base64) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        String message;
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                saveToDownloads(safe, mime, data);
                message = "Đã lưu " + safe + " vào Tải về";
            } else {
                File file = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), safe);
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(data);
                }
                message = "Đã lưu " + file.getAbsolutePath();
            }
        } catch (IOException | IllegalArgumentException e) {
            message = "Không lưu được tệp " + safe;
        }
        String shown = message;
        activity.runOnUiThread(() -> Toast.makeText(activity, shown, Toast.LENGTH_LONG).show());
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.Q)
    private void saveToDownloads(String name, String mime, byte[] data) throws IOException {
        ContentResolver resolver = activity.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime.split(";")[0]);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("MediaStore");
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("MediaStore");
            out.write(data);
        } catch (IOException e) {
            resolver.delete(uri, null, null);
            throw e;
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, values, null, null);
    }
}
