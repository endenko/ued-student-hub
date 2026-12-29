package vn.edu.ued.calculate;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeBridge.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Nút quay lại: đóng hộp thoại hoặc menu trước, rồi về trang trước, hết trang thì thu app xuống.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                web.evaluateJavascript("Boolean(window.UedBack && window.UedBack())", (closed) -> {
                    if ("true".equals(closed)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
