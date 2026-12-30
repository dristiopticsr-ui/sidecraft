package li.devs.brevimo.host;

import android.content.ContentResolver;
import android.net.Uri;
import android.webkit.MimeTypeMap;

import androidx.documentfile.provider.DocumentFile;

import java.io.InputStream;
import java.net.URLDecoder;
import java.util.List;
import java.util.Map;

import fi.iki.elonen.NanoHTTPD;

public class LocalWebServer extends NanoHTTPD {
    public interface RequestListener { void onServed(String path); }

    private final ContentResolver resolver;
    private final DocumentFile root;
    private final String accessToken;
    private final RequestListener listener;

    public LocalWebServer(int port, ContentResolver resolver, Uri folderUri, String accessToken, RequestListener listener) {
        super(port);
        this.resolver = resolver;
        this.root = DocumentFile.fromTreeUri(nullSafeContext(resolver), folderUri);
        this.accessToken = accessToken;
        this.listener = listener;
    }

    // DocumentFile.fromTreeUri requires a Context. Kept as a helper to keep the constructor explicit.
    private static android.content.Context nullSafeContext(ContentResolver resolver) {
        return HostApplication.getContext();
    }

    @Override
    public Response serve(IHTTPSession session) {
        Method method = session.getMethod();
        if (method != Method.GET && method != Method.HEAD) {
            return response(Response.Status.METHOD_NOT_ALLOWED, "text/plain; charset=utf-8", "GET and HEAD only");
        }

        String requestedToken = first(session.getParameters(), "access");
        boolean authorized = accessToken.equals(requestedToken) || hasTokenCookie(session.getHeaders());
        if (!authorized) {
            Response denied = response(Response.Status.FORBIDDEN, "text/html; charset=utf-8",
                    "<!doctype html><meta name='viewport' content='width=device-width'><title>Private site</title>" +
                    "<style>body{font:16px system-ui;padding:32px;max-width:560px;margin:auto}</style>" +
                    "<h2>This website is private</h2><p>Open the complete share link from BREVIMO HOST to access it.</p>");
            commonHeaders(denied);
            return denied;
        }

        try {
            String rawPath = session.getUri();
            String path = URLDecoder.decode(rawPath.replace("+", "%2B"), "UTF-8");
            if (path.contains("\\") || path.indexOf('\0') >= 0) {
                return response(Response.Status.BAD_REQUEST, "text/plain; charset=utf-8", "Invalid path");
            }
            while (path.startsWith("/")) path = path.substring(1);

            DocumentFile target = resolve(path);
            if (target == null && !path.isEmpty() && !path.contains(".")) {
                target = root.findFile("index.html"); // Browser history routing for static SPA builds.
            }
            if (target == null || !target.exists() || !target.isFile()) {
                Response missing = response(Response.Status.NOT_FOUND, "text/html; charset=utf-8",
                        "<!doctype html><meta name='viewport' content='width=device-width'><title>404</title><h2>404 — File not found</h2><p>Check the URL and the selected website folder.</p>");
                commonHeaders(missing);
                setCookieIfNeeded(missing, requestedToken);
                return missing;
            }

            InputStream input = resolver.openInputStream(target.getUri());
            if (input == null) return response(Response.Status.NOT_FOUND, "text/plain", "File could not be opened");
            String mime = mimeType(target.getName());
            Response ok = newChunkedResponse(Response.Status.OK, mime, input);
            commonHeaders(ok);
            setCookieIfNeeded(ok, requestedToken);
            if (listener != null) listener.onServed("/" + path);
            return ok;
        } catch (SecurityException error) {
            return response(Response.Status.FORBIDDEN, "text/plain; charset=utf-8", "Folder permission was revoked. Re-select the folder in BREVIMO HOST.");
        } catch (Exception error) {
            return response(Response.Status.INTERNAL_ERROR, "text/plain; charset=utf-8", "Unable to read this file: " + safeMessage(error));
        }
    }

    private DocumentFile resolve(String path) {
        DocumentFile current = root;
        if (path == null || path.isEmpty()) return current.findFile("index.html");
        String[] parts = path.split("/");
        for (String part : parts) {
            if (part.isEmpty()) continue;
            if (part.equals(".") || part.equals("..")) return null;
            current = current.findFile(part);
            if (current == null) return null;
        }
        if (current != null && current.isDirectory()) return current.findFile("index.html");
        return current;
    }

    private boolean hasTokenCookie(Map<String, String> headers) {
        String cookie = headers.get("cookie");
        if (cookie == null) return false;
        String wanted = "brevimo_host=" + accessToken;
        for (String part : cookie.split(";")) if (wanted.equals(part.trim())) return true;
        return false;
    }

    private void setCookieIfNeeded(Response response, String suppliedToken) {
        if (accessToken.equals(suppliedToken)) {
            response.addHeader("Set-Cookie", "brevimo_host=" + accessToken + "; Path=/; HttpOnly; SameSite=Strict");
        }
    }

    private void commonHeaders(Response response) {
        response.addHeader("Cache-Control", "no-store");
        response.addHeader("X-Content-Type-Options", "nosniff");
        response.addHeader("Referrer-Policy", "no-referrer");
    }

    private Response response(Response.Status status, String mime, String body) {
        return newFixedLengthResponse(status, mime, body);
    }

    private String mimeType(String name) {
        String ext = MimeTypeMap.getFileExtensionFromUrl(name);
        if (ext == null) ext = "";
        String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase());
        if (mime != null) return mime;
        switch (ext.toLowerCase()) {
            case "mjs": return "text/javascript; charset=utf-8";
            case "json": return "application/json; charset=utf-8";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "webmanifest": return "application/manifest+json";
            default: return "application/octet-stream";
        }
    }

    private String first(Map<String, List<String>> values, String key) {
        List<String> list = values.get(key);
        return list == null || list.isEmpty() ? null : list.get(0);
    }

    private String safeMessage(Exception error) {
        String message = error.getMessage();
        return message == null ? error.getClass().getSimpleName() : message;
    }
}
