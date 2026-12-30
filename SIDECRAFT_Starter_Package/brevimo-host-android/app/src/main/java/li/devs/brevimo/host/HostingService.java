package li.devs.brevimo.host;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.net.wifi.WifiManager;

import androidx.documentfile.provider.DocumentFile;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.List;

public class HostingService extends Service {
    public static final String ACTION_START = "li.devs.brevimo.host.START";
    public static final String ACTION_STOP = "li.devs.brevimo.host.STOP";
    public static final String EXTRA_FOLDER_URI = "folder_uri";
    public static final String EXTRA_PORT = "port";

    private static final String PREFS = "brevimo_host";
    private static final String KEY_FOLDER = "folder_uri";
    private static final String KEY_PORT = "port";
    private static final String KEY_RUNNING = "running";
    private static final String KEY_LAN_URL = "lan_url";
    private static final String KEY_LOCAL_URL = "local_url";
    private static final String KEY_TOKEN = "access_token";
    private static final String KEY_ERROR = "error";
    private static final String KEY_REQUESTS = "requests";
    private static final String CHANNEL_ID = "brevimo_host_server";
    private static final int NOTIFICATION_ID = 4108;

    private LocalWebServer server;
    private SharedPreferences prefs;
    private String lanUrl = "";
    private int requestCount = 0;
    private PowerManager.WakeLock cpuWakeLock;
    private WifiManager.WifiLock wifiLock;

    @Override public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        createNotificationChannel();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopHosting();
            stopForeground(true);
            stopSelf(startId);
            return START_NOT_STICKY;
        }

        startAsForeground("Preparing local web server…");

        String folder = intent == null ? prefs.getString(KEY_FOLDER, null) : intent.getStringExtra(EXTRA_FOLDER_URI);
        int port = intent == null ? prefs.getInt(KEY_PORT, 8080) : intent.getIntExtra(EXTRA_PORT, 8080);
        if (folder == null || folder.isEmpty()) {
            fail("Choose a website folder first.");
            return START_NOT_STICKY;
        }
        prefs.edit().putString(KEY_FOLDER, folder).putInt(KEY_PORT, port).apply();
        startHosting(Uri.parse(folder), port);
        return START_STICKY;
    }

    private void startHosting(Uri folderUri, int port) {
        stopServerOnly();
        DocumentFile root = DocumentFile.fromTreeUri(this, folderUri);
        DocumentFile index = root == null ? null : root.findFile("index.html");
        if (index == null || !index.isFile()) {
            fail("The selected folder does not contain index.html.");
            return;
        }
        try {
            String token = createToken();
            LocalWebServer candidate = new LocalWebServer(port, getContentResolver(), folderUri, token,
                    path -> onRequestServed(path));
            candidate.start(10_000, false);
            server = candidate;
            acquireKeepAliveLocks();
            requestCount = 0;
            String host = findLanAddress();
            String local = "http://127.0.0.1:" + port + "/?access=" + token;
            lanUrl = host.isEmpty() ? "" : "http://" + host + ":" + port + "/?access=" + token;
            prefs.edit()
                    .putBoolean(KEY_RUNNING, true)
                    .putString(KEY_TOKEN, token)
                    .putString(KEY_LOCAL_URL, local)
                    .putString(KEY_LAN_URL, lanUrl)
                    .putString(KEY_ERROR, "")
                    .putInt(KEY_REQUESTS, 0)
                    .apply();
            updateNotification(lanUrl.isEmpty() ? "Running locally · connect to Wi-Fi for LAN sharing" : "Running on " + host + ":" + port);
        } catch (Exception error) {
            fail("Could not bind port " + port + ": " + safeMessage(error));
        }
    }

    private void onRequestServed(String path) {
        requestCount++;
        prefs.edit().putInt(KEY_REQUESTS, requestCount).putString("last_request", path).apply();
        if (requestCount == 1 || requestCount % 10 == 0) {
            updateNotification("Serving website · " + requestCount + " requests");
        }
    }

    private void fail(String message) {
        stopServerOnly();
        prefs.edit().putBoolean(KEY_RUNNING, false).putString(KEY_LAN_URL, "")
                .putString(KEY_LOCAL_URL, "").putString(KEY_ERROR, message).apply();
        updateNotification(message);
        stopForeground(true);
        stopSelf();
    }

    private void stopHosting() {
        stopServerOnly();
        prefs.edit().putBoolean(KEY_RUNNING, false).putString(KEY_LAN_URL, "")
                .putString(KEY_LOCAL_URL, "").putString(KEY_ERROR, "").apply();
    }

    private void stopServerOnly() {
        if (server != null) {
            try { server.stop(); } catch (Exception ignored) {}
            server = null;
        }
        releaseKeepAliveLocks();
    }

    private void acquireKeepAliveLocks() {
        try {
            PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
            if (power != null && (cpuWakeLock == null || !cpuWakeLock.isHeld())) {
                cpuWakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BREVIMO_HOST:server");
                cpuWakeLock.setReferenceCounted(false);
                cpuWakeLock.acquire();
            }
        } catch (Exception ignored) {}
        try {
            WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            if (wifi != null && (wifiLock == null || !wifiLock.isHeld())) {
                int mode = Build.VERSION.SDK_INT >= 34 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wifi.createWifiLock(mode, "BREVIMO_HOST:wifi");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseKeepAliveLocks() {
        try { if (cpuWakeLock != null && cpuWakeLock.isHeld()) cpuWakeLock.release(); } catch (Exception ignored) {}
        try { if (wifiLock != null && wifiLock.isHeld()) wifiLock.release(); } catch (Exception ignored) {}
        cpuWakeLock = null;
        wifiLock = null;
    }

    private void startAsForeground(String message) {
        Notification notification = buildNotification(message);
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "BREVIMO HOST server", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Shows when your local website server is running.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification(String message) {
        Intent stop = new Intent(this, HostingService.class);
        stop.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(this, 1, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(this, 2, open,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));

        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setSmallIcon(R.drawable.ic_host)
                .setContentTitle("BREVIMO HOST")
                .setContentText(message)
                .setContentIntent(openPending)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop server", stopPending);
        return builder.build();
    }

    private void updateNotification(String message) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        manager.notify(NOTIFICATION_ID, buildNotification(message));
    }

    private String findLanAddress() {
        try {
            List<NetworkInterface> interfaces = new ArrayList<>();
            Enumeration<NetworkInterface> all = NetworkInterface.getNetworkInterfaces();
            while (all != null && all.hasMoreElements()) {
                NetworkInterface ni = all.nextElement();
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                String name = ni.getName().toLowerCase();
                if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("pdp")) continue;
                interfaces.add(ni);
            }
            Collections.sort(interfaces, Comparator.comparingInt(ni -> {
                String n = ni.getName().toLowerCase();
                if (n.contains("wlan") || n.contains("wifi")) return 0;
                if (n.contains("ap") || n.contains("swlan") || n.contains("p2p")) return 1;
                if (n.contains("eth")) return 2;
                return 3;
            }));
            for (NetworkInterface ni : interfaces) {
                Enumeration<InetAddress> addresses = ni.getInetAddresses();
                while (addresses.hasMoreElements()) {
                    InetAddress address = addresses.nextElement();
                    if (address instanceof Inet4Address && !address.isLoopbackAddress()
                            && !address.isLinkLocalAddress()) {
                        return address.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    private String createToken() {
        byte[] bytes = new byte[18];
        new SecureRandom().nextBytes(bytes);
        return android.util.Base64.encodeToString(bytes,
                android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING);
    }

    private String safeMessage(Exception error) {
        String message = error.getMessage();
        return message == null || message.trim().isEmpty() ? error.getClass().getSimpleName() : message;
    }

    @Override public void onDestroy() {
        stopServerOnly();
        prefs.edit().putBoolean(KEY_RUNNING, false).putString(KEY_LAN_URL, "").putString(KEY_LOCAL_URL, "").apply();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
