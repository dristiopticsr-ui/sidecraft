package li.devs.brevimo.host;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.documentfile.provider.DocumentFile;

import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQUEST_FOLDER = 4101;
    private static final int REQUEST_NOTIFICATIONS = 4102;
    private static final String PREFS = "brevimo_host";
    private static final String KEY_FOLDER = "folder_uri";
    private static final String KEY_PORT = "port";
    private static final String KEY_RUNNING = "running";
    private static final String KEY_LAN_URL = "lan_url";
    private static final String KEY_LOCAL_URL = "local_url";
    private static final String KEY_ERROR = "error";
    private static final String KEY_REQUESTS = "requests";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private TextView folderValue;
    private TextView statusValue;
    private TextView lanUrlValue;
    private TextView localUrlValue;
    private TextView requestValue;
    private EditText portInput;
    private Button startButton;
    private Button stopButton;
    private Button openButton;
    private Button shareButton;

    private final Runnable refreshRunnable = new Runnable() {
        @Override public void run() {
            refreshStatus();
            handler.postDelayed(this, 1200);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        getWindow().setStatusBarColor(0xFF20231E);
        getWindow().setNavigationBarColor(0xFF20231E);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        buildScreen();
        restoreSelection();
        requestNotificationPermission();
    }

    private void buildScreen() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(0xFFFAF9F6);

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(20), dp(22), dp(20), dp(28));
        scroll.addView(page, new ScrollView.LayoutParams(-1, -2));

        TextView eyebrow = text("BREVIMO / ANDROID SERVER", 10, 0xFF71816B, true);
        eyebrow.setLetterSpacing(0.16f);
        page.addView(eyebrow, margin(-1, -2, 0, 0, 0, 14));

        TextView title = text("Your website.\nRunning on your phone.", 31, 0xFF20231E, true);
        title.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        title.setLineSpacing(dp(2), 1f);
        page.addView(title, margin(-1, -2, 0, 0, 0, 10));

        TextView intro = text("Pick a folder containing index.html, then start a real local web server. No fake preview and no cloud account.", 14, 0xFF686D63, false);
        intro.setLineSpacing(dp(4), 1f);
        page.addView(intro, margin(-1, -2, 0, 0, 0, 22));

        LinearLayout folderCard = card();
        page.addView(folderCard, margin(-1, -2, 0, 0, 0, 14));
        folderCard.addView(text("1  /  CHOOSE WEBSITE FOLDER", 10, 0xFF71816B, true));
        folderValue = text("No folder selected", 14, 0xFF20231E, true);
        folderValue.setPadding(0, dp(10), 0, dp(10));
        folderCard.addView(folderValue);
        Button chooseButton = button("Choose folder", false);
        folderCard.addView(chooseButton, margin(-1, dp(46), 0, 0, 0, 0));
        chooseButton.setOnClickListener(v -> chooseFolder());

        LinearLayout serverCard = card();
        page.addView(serverCard, margin(-1, -2, 0, 0, 0, 14));
        serverCard.addView(text("2  /  SERVER SETTINGS", 10, 0xFF71816B, true));
        TextView portLabel = text("Port number  (1024–65535)", 12, 0xFF686D63, true);
        serverCard.addView(portLabel, margin(-1, -2, 0, 0, 0, 7));
        portInput = new EditText(this);
        portInput.setSingleLine(true);
        portInput.setText(String.valueOf(prefs.getInt(KEY_PORT, 8080)));
        portInput.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        portInput.setTextSize(15);
        portInput.setPadding(dp(12), dp(8), dp(12), dp(8));
        portInput.setBackground(background(0xFFFAF9F6, 0xFFE5E2DC, 10));
        serverCard.addView(portInput, margin(-1, dp(48), 0, 0, 0, 8));
        TextView settingsHint = text("The server listens on your phone's Wi-Fi network. Port 8080 is the default.", 10, 0xFF777B73, false);
        serverCard.addView(settingsHint);

        LinearLayout actionRow = new LinearLayout(this);
        actionRow.setOrientation(LinearLayout.HORIZONTAL);
        page.addView(actionRow, margin(-1, dp(52), 0, 0, 0, 16));
        startButton = button("Start server", true);
        stopButton = button("Stop server", false);
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, dp(52), 1f);
        half.setMargins(0, dp(8), dp(6), 0);
        actionRow.addView(startButton, half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, dp(52), 1f);
        half2.setMargins(dp(6), dp(8), 0, 0);
        actionRow.addView(stopButton, half2);
        startButton.setOnClickListener(v -> startServer());
        stopButton.setOnClickListener(v -> stopServer());

        LinearLayout statusCard = card();
        page.addView(statusCard, margin(-1, -2, 0, 0, 0, 14));
        statusCard.addView(text("3  /  LIVE SERVER STATUS", 10, 0xFF71816B, true));
        statusValue = text("Server stopped", 18, 0xFF20231E, true);
        statusValue.setPadding(0, dp(12), 0, dp(4));
        statusCard.addView(statusValue);
        lanUrlValue = text("LAN address will appear here", 12, 0xFF20231E, true);
        lanUrlValue.setPadding(0, dp(7), 0, dp(2));
        statusCard.addView(lanUrlValue);
        localUrlValue = text("Local address: —", 11, 0xFF686D63, false);
        statusCard.addView(localUrlValue, margin(-1, -2, 0, 0, 0, 7));
        lanUrlValue.setOnClickListener(v -> copy(lanUrlValue.getText().toString()));
        localUrlValue.setOnClickListener(v -> copy(localUrlValue.getText().toString().replace("Local address: ", "")));

        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        statusCard.addView(controls);
        openButton = button("Open website", false);
        shareButton = button("Share link", false);
        LinearLayout.LayoutParams c1 = new LinearLayout.LayoutParams(0, dp(44), 1f);
        c1.setMargins(0, dp(6), dp(5), 0);
        controls.addView(openButton, c1);
        LinearLayout.LayoutParams c2 = new LinearLayout.LayoutParams(0, dp(44), 1f);
        c2.setMargins(dp(5), dp(6), 0, 0);
        controls.addView(shareButton, c2);
        openButton.setOnClickListener(v -> openWebsite());
        shareButton.setOnClickListener(v -> shareWebsite());

        LinearLayout activityCard = card();
        page.addView(activityCard, margin(-1, -2, 0, 0, 0, 14));
        activityCard.addView(text("4  /  REQUEST ACTIVITY", 10, 0xFF71816B, true));
        requestValue = text("0 requests served", 12, 0xFF686D63, false);
        requestValue.setPadding(0, dp(10), 0, 0);
        activityCard.addView(requestValue);

        LinearLayout note = card();
        note.setBackground(background(0xFFF0F1EA, 0xFFE1E5D9, 12));
        page.addView(note, margin(-1, -2, 0, 0, 0, 12));
        note.addView(text("IMPORTANT", 10, 0xFF71816B, true));
        TextView noteBody = text("Your phone and the visitor's device must be on the same Wi-Fi network. Anyone with the private share link can view this folder while the server is running. Do not host passwords, private documents or sensitive files. This first version serves static websites only (HTML, CSS, JS, images).", 11, 0xFF5E645B, false);
        noteBody.setLineSpacing(dp(3), 1f);
        note.addView(noteBody, margin(-1, -2, 0, 0, 0, 0));
        TextView batteryNote = text("Background note: BREVIMO HOST keeps temporary CPU/Wi-Fi locks while serving so the site is more likely to stay reachable with the screen off. This uses extra battery. Android manufacturer battery controls can still stop background services.", 10, 0xFF686D63, false);
        batteryNote.setLineSpacing(dp(3), 1f);
        page.addView(batteryNote, margin(-1, -2, 2, 0, 2, 8));

        setContentView(scroll);
        refreshStatus();
    }

    private void restoreSelection() {
        String value = prefs.getString(KEY_FOLDER, null);
        if (value == null || value.isEmpty()) {
            folderValue.setText("No folder selected");
            return;
        }
        DocumentFile folder = DocumentFile.fromTreeUri(this, Uri.parse(value));
        if (folder == null || !folder.exists() || !folder.isDirectory()) {
            folderValue.setText("Folder access expired — choose it again");
            return;
        }
        folderValue.setText(folder.getName() == null ? "Selected website folder" : folder.getName());
    }

    private void chooseFolder() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(intent, REQUEST_FOLDER);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_FOLDER && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (SecurityException ignored) {}
            DocumentFile folder = DocumentFile.fromTreeUri(this, uri);
            if (folder == null || !folder.isDirectory()) {
                toast("That folder could not be opened."); return;
            }
            prefs.edit().putString(KEY_FOLDER, uri.toString()).apply();
            String name = folder.getName() == null ? "Selected website folder" : folder.getName();
            folderValue.setText(name);
            DocumentFile index = folder.findFile("index.html");
            if (index == null || !index.isFile()) {
                toast("Folder selected. Add an index.html file before starting.");
            } else {
                toast("Website folder selected.");
            }
            refreshStatus();
        }
    }

    private void startServer() {
        String folder = prefs.getString(KEY_FOLDER, null);
        if (folder == null) { toast("Choose a website folder first."); return; }
        int port;
        try { port = Integer.parseInt(portInput.getText().toString().trim()); }
        catch (Exception ex) { toast("Enter a valid port number."); return; }
        if (port < 1024 || port > 65535) { toast("Port must be between 1024 and 65535."); return; }

        DocumentFile root = DocumentFile.fromTreeUri(this, Uri.parse(folder));
        DocumentFile index = root == null ? null : root.findFile("index.html");
        if (index == null || !index.isFile()) {
            toast("This folder needs an index.html file.");
            return;
        }
        prefs.edit().putInt(KEY_PORT, port).apply();
        Intent intent = new Intent(this, HostingService.class);
        intent.setAction(HostingService.ACTION_START);
        intent.putExtra(HostingService.EXTRA_FOLDER_URI, folder);
        intent.putExtra(HostingService.EXTRA_PORT, port);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
            else startService(intent);
            toast("Starting the real web server…");
        } catch (Exception ex) {
            toast("Could not start the server: " + ex.getMessage());
        }
    }

    private void stopServer() {
        Intent intent = new Intent(this, HostingService.class);
        intent.setAction(HostingService.ACTION_STOP);
        startService(intent);
        refreshStatus();
    }

    private void openWebsite() {
        String url = prefs.getString(KEY_LOCAL_URL, "");
        if (url.isEmpty()) { toast("Start the server first."); return; }
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
        catch (Exception ex) { toast("No browser app is available."); }
    }

    private void shareWebsite() {
        String url = prefs.getString(KEY_LAN_URL, "");
        if (url.isEmpty()) { toast("Start the server and connect to Wi-Fi first."); return; }
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("text/plain");
        share.putExtra(Intent.EXTRA_SUBJECT, "Website hosted from my phone");
        share.putExtra(Intent.EXTRA_TEXT, "Open this private local website link on the same Wi-Fi network:\n" + url);
        startActivity(Intent.createChooser(share, "Share your local website"));
    }

    private void copy(String value) {
        if (value == null || value.isEmpty() || value.contains("will appear") || value.endsWith("—")) {
            toast("There is no address to copy yet."); return;
        }
        ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        clipboard.setPrimaryClip(ClipData.newPlainText("BREVIMO HOST URL", value));
        toast("Address copied.");
    }

    private void refreshStatus() {
        if (prefs == null || statusValue == null) return;
        boolean running = prefs.getBoolean(KEY_RUNNING, false);
        String error = prefs.getString(KEY_ERROR, "");
        statusValue.setText(running ? "●  Server is running" : (error.isEmpty() ? "○  Server stopped" : error));
        statusValue.setTextColor(running ? 0xFF54764C : (error.isEmpty() ? 0xFF686D63 : 0xFFAD5A50));
        String lan = prefs.getString(KEY_LAN_URL, "");
        String local = prefs.getString(KEY_LOCAL_URL, "");
        lanUrlValue.setText(lan.isEmpty() ? "LAN address will appear here" : lan);
        localUrlValue.setText(local.isEmpty() ? "Local address: —" : "Local address: " + local);
        requestValue.setText(prefs.getInt(KEY_REQUESTS, 0) + " requests served");
        startButton.setEnabled(!running);
        startButton.setAlpha(running ? 0.45f : 1f);
        stopButton.setEnabled(running);
        stopButton.setAlpha(running ? 1f : 0.45f);
        openButton.setEnabled(running && !local.isEmpty());
        shareButton.setEnabled(running && !lan.isEmpty());
        String folder = prefs.getString(KEY_FOLDER, "");
        if (!folder.isEmpty()) {
            DocumentFile doc = DocumentFile.fromTreeUri(this, Uri.parse(folder));
            if (doc != null && folderValue != null) folderValue.setText(doc.getName() == null ? "Selected website folder" : doc.getName());
        }
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATIONS);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        handler.removeCallbacks(refreshRunnable);
        handler.post(refreshRunnable);
    }
    @Override protected void onPause() {
        handler.removeCallbacks(refreshRunnable);
        super.onPause();
    }

    private LinearLayout card() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dp(16), dp(16), dp(16), dp(16));
        layout.setBackground(background(0xFFFFFFFF, 0xFFE5E2DC, 14));
        return layout;
    }

    private Button button(String label, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(12);
        b.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        b.setTextColor(primary ? 0xFFFFFFFF : 0xFF20231E);
        b.setPadding(dp(10), 0, dp(10), 0);
        b.setBackground(background(primary ? 0xFF20231E : 0xFFF2F2ED, primary ? 0xFF20231E : 0xFFE2E2DA, 10));
        return b;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        return v;
    }

    private GradientDrawable background(int color, int stroke, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color); d.setCornerRadius(dp(radius)); d.setStroke(dp(1), stroke);
        return d;
    }

    private LinearLayout.LayoutParams margin(int width, int height, int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(width < 0 ? width : dp(width), height < 0 ? height : dp(height));
        lp.setMargins(dp(left), dp(top), dp(right), dp(bottom));
        return lp;
    }

    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private void toast(String value) { Toast.makeText(this, value, Toast.LENGTH_SHORT).show(); }
}
