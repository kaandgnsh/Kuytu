package com.kuytu.browser;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.LinearLayout;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;

public class MainActivity extends Activity {
    private static GeckoRuntime runtime;
    private GeckoSession session;
    private EditText urlBar;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        urlBar = new EditText(this);
        urlBar.setSingleLine(true);
        urlBar.setHint("Adres yaz veya ara…");
        urlBar.setImeOptions(EditorInfo.IME_ACTION_GO);

        GeckoView view = new GeckoView(this);
        root.addView(urlBar, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(view, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1.0f));
        setContentView(root);

        if (runtime == null) {
            GeckoRuntimeSettings settings = new GeckoRuntimeSettings.Builder()
                .aboutConfigEnabled(true)
                .build();
            runtime = GeckoRuntime.create(getApplicationContext(), settings);
            runtime.getWebExtensionController()
                .ensureBuiltIn("resource://android/assets/extensions/kuytu-panel/", "kuytu@kuytu.local");
        }

        session = new GeckoSession();
        session.open(runtime);
        view.setSession(session);

        urlBar.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO ||
                (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                navigate(urlBar.getText().toString().trim());
                return true;
            }
            return false;
        });

        Intent intent = getIntent();
        Uri data = intent != null ? intent.getData() : null;
        navigate(data != null ? data.toString() : "https://duckduckgo.com");
    }

    private void navigate(String input) {
        if (input.isEmpty()) return;
        String url = input.contains("://") ? input
            : (input.contains(".") && !input.contains(" ") ? "https://" + input
            : "https://duckduckgo.com/?q=" + Uri.encode(input));
        urlBar.setText(url);
        session.loadUri(url);
    }

    @Override
    public void onBackPressed() {
        session.goBack();
    }
}
