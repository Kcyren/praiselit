package church.psalter.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Psalter Hub inside the Android app: a tablet (or phone) becomes the meeting point with no internet.
 * Same job and same messages as the laptop hub (tools/psalter-hub/hub.mjs):
 *  - serves the Psalter app (the web files inside this APK) at http://<this-device>:8090
 *  - relays live messages between everyone in a session over a WebSocket at /ws
 *  - /hub-info tells the app its addresses on the hotspot / Wi-Fi
 */
public final class HubServer {
    private static final String TAG = "PsalterHub";
    private static final int MAX = 32 * 1024 * 1024;

    private static ServerSocket server;
    private static ExecutorService pool;
    private static ScheduledExecutorService pinger;
    private static AssetManager assets;
    private static int port = 8090;

    private static final Map<String, Set<Client>> rooms = new HashMap<>();
    private static final Set<Client> clients = Collections.newSetFromMap(new ConcurrentHashMap<Client, Boolean>());

    private HubServer() {}

    public static synchronized boolean isRunning() {
        return server != null && !server.isClosed();
    }

    public static int port() {
        return port;
    }

    public static synchronized void start(Context context, int p) throws IOException {
        if (isRunning()) return;
        assets = context.getAssets();
        port = p;
        ServerSocket s = new ServerSocket();
        s.setReuseAddress(true);
        s.bind(new InetSocketAddress((InetAddress) null, p)); // every network: hotspot, Wi-Fi, this device
        server = s;
        pool = Executors.newCachedThreadPool();
        final ServerSocket accepting = s;
        pool.execute(new Runnable() {
            @Override
            public void run() {
                acceptLoop(accepting);
            }
        });
        pinger = Executors.newSingleThreadScheduledExecutor();
        pinger.scheduleAtFixedRate(new Runnable() {
            @Override
            public void run() {
                ping();
            }
        }, 20, 20, TimeUnit.SECONDS);
        Log.i(TAG, "hub started on port " + p);
    }

    public static synchronized void stop() {
        if (server != null) closeQuietly(server);
        server = null;
        for (Client c : clients) closeQuietly(c.sock);
        clients.clear();
        synchronized (rooms) {
            rooms.clear();
        }
        if (pinger != null) pinger.shutdownNow();
        if (pool != null) pool.shutdownNow();
        pinger = null;
        pool = null;
        Log.i(TAG, "hub stopped");
    }

    private static void acceptLoop(ServerSocket s) {
        while (!s.isClosed()) {
            try {
                final Socket sock = s.accept();
                ExecutorService p = pool;
                if (p == null) {
                    closeQuietly(sock);
                    return;
                }
                p.execute(new Runnable() {
                    @Override
                    public void run() {
                        handle(sock);
                    }
                });
            } catch (Exception e) {
                if (s.isClosed()) return;
            }
        }
    }

    // ------------------------------------------------------------ HTTP

    private static void handle(Socket sock) {
        try {
            sock.setTcpNoDelay(true);
            sock.setSoTimeout(30000);
            InputStream in = new BufferedInputStream(sock.getInputStream());
            OutputStream out = sock.getOutputStream();
            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) {
                closeQuietly(sock);
                return;
            }
            Map<String, String> headers = new HashMap<>();
            String line;
            int count = 0;
            while ((line = readLine(in)) != null && !line.isEmpty() && count++ < 100) {
                int i = line.indexOf(':');
                if (i > 0) headers.put(line.substring(0, i).trim().toLowerCase(Locale.ROOT), line.substring(i + 1).trim());
            }
            String[] parts = requestLine.split(" ");
            String method = parts[0];
            String path = parts.length > 1 ? parts[1] : "/";
            int q = path.indexOf('?');
            if (q >= 0) path = path.substring(0, q);
            try {
                path = URLDecoder.decode(path.replace("+", "%2B"), "UTF-8");
            } catch (Exception e) {
                path = "/";
            }

            String upgrade = headers.get("upgrade");
            if (upgrade != null && upgrade.equalsIgnoreCase("websocket")) {
                upgrade(sock, in, out, path, headers);
                return;
            }
            if ("OPTIONS".equals(method)) {
                writeHead(out, 204, "No Content", null, 0, null);
            } else if ("/hub-info".equals(path)) {
                JSONObject o = new JSONObject();
                JSONArray ips = new JSONArray();
                for (String ip : lanAddresses()) ips.put(ip);
                o.put("ips", ips);
                o.put("port", port);
                synchronized (rooms) {
                    o.put("sessions", rooms.size());
                }
                o.put("app", true);
                byte[] body = o.toString().getBytes(StandardCharsets.UTF_8);
                writeHead(out, 200, "OK", "application/json", body.length, "no-store");
                out.write(body);
            } else {
                serveFile(out, path, "HEAD".equals(method));
            }
            out.flush();
        } catch (Exception e) {
            // a phone went away mid-request
        } finally {
            closeQuietly(sock); // a WebSocket was already closed by its reader
        }
    }

    private static String readLine(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        int c;
        boolean any = false;
        while ((c = in.read()) != -1) {
            any = true;
            if (c == '\n') break;
            if (c != '\r') b.append((char) c);
            if (b.length() > 8192) throw new IOException("line too long");
        }
        return any ? b.toString() : null;
    }

    private static void writeHead(OutputStream out, int code, String status, String type, long len, String cache) throws IOException {
        StringBuilder b = new StringBuilder();
        b.append("HTTP/1.1 ").append(code).append(' ').append(status).append("\r\n");
        b.append("Access-Control-Allow-Origin: *\r\n");
        b.append("Access-Control-Allow-Methods: GET, OPTIONS\r\n");
        b.append("Access-Control-Allow-Headers: *\r\n");
        b.append("Access-Control-Allow-Private-Network: true\r\n");
        if (type != null) b.append("Content-Type: ").append(type).append("\r\n");
        if (cache != null) b.append("Cache-Control: ").append(cache).append("\r\n");
        b.append("Content-Length: ").append(len).append("\r\n");
        b.append("Connection: close\r\n\r\n");
        out.write(b.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] readAsset(String name) {
        InputStream is = null;
        try {
            is = assets.open(name);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) bo.write(buf, 0, n);
            return bo.toByteArray();
        } catch (IOException e) {
            return null; // missing (or a folder)
        } finally {
            if (is != null) {
                try {
                    is.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private static void serveFile(OutputStream out, String path, boolean head) throws IOException {
        if (path.contains("..") || path.contains("\\")) path = "/";
        String rel = path.startsWith("/") ? path.substring(1) : path;
        byte[] body = rel.isEmpty() || rel.endsWith("/") ? null : readAsset("public/" + rel);
        String name = rel;
        if (body == null) {
            String last = rel.substring(rel.lastIndexOf('/') + 1);
            // Page addresses (/live/1234) get the app; a missing file with an extension is a real 404.
            if (last.contains(".") && !last.endsWith(".html")) {
                byte[] nf = "Not found".getBytes(StandardCharsets.UTF_8);
                writeHead(out, 404, "Not Found", "text/plain; charset=utf-8", nf.length, null);
                if (!head) out.write(nf);
                return;
            }
            body = readAsset("public/index.html");
            name = "index.html";
            if (body == null) {
                byte[] msg = "<h1>Psalter Hub is running</h1>".getBytes(StandardCharsets.UTF_8);
                writeHead(out, 200, "OK", "text/html; charset=utf-8", msg.length, "no-cache");
                if (!head) out.write(msg);
                return;
            }
        }
        boolean immutable = rel.startsWith("assets/");
        writeHead(out, 200, "OK", typeOf(name), body.length, immutable ? "public, max-age=31536000, immutable" : "no-cache");
        if (!head) out.write(body);
    }

    private static String typeOf(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        int dot = n.lastIndexOf('.');
        String ext = dot >= 0 ? n.substring(dot) : "";
        switch (ext) {
            case ".html": return "text/html; charset=utf-8";
            case ".js":
            case ".mjs": return "text/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json";
            case ".webmanifest": return "application/manifest+json";
            case ".svg": return "image/svg+xml";
            case ".png": return "image/png";
            case ".jpg":
            case ".jpeg": return "image/jpeg";
            case ".webp": return "image/webp";
            case ".ico": return "image/x-icon";
            case ".woff2": return "font/woff2";
            case ".woff": return "font/woff";
            case ".ttf": return "font/ttf";
            case ".wasm": return "application/wasm";
            case ".txt": return "text/plain; charset=utf-8";
            case ".gz": return "application/gzip";
            default: return "application/octet-stream";
        }
    }

    // ------------------------------------------------------------ WebSocket (RFC 6455, text only)

    static final class Client {
        final Socket sock;
        final OutputStream out;
        volatile boolean alive = true;
        volatile String room;
        volatile String role;

        Client(Socket sock, OutputStream out) {
            this.sock = sock;
            this.out = out;
        }

        synchronized void sendRaw(int op, byte[] data) {
            try {
                int len = data.length;
                if (len < 126) {
                    out.write(new byte[]{(byte) (0x80 | op), (byte) len});
                } else if (len < 65536) {
                    out.write(new byte[]{(byte) (0x80 | op), (byte) 126, (byte) (len >>> 8), (byte) len});
                } else {
                    byte[] h = new byte[10];
                    h[0] = (byte) (0x80 | op);
                    h[1] = (byte) 127;
                    long l = len;
                    for (int i = 0; i < 8; i++) h[9 - i] = (byte) (l >>> (8 * i));
                    out.write(h);
                }
                out.write(data);
                out.flush();
            } catch (IOException e) {
                closeQuietly(sock);
            }
        }

        void send(String text) {
            sendRaw(0x1, text.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static void upgrade(Socket sock, InputStream in, OutputStream out, String path, Map<String, String> h) throws IOException {
        String key = h.get("sec-websocket-key");
        if (key == null || !"/ws".equals(path)) {
            out.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.UTF_8));
            return;
        }
        String accept;
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-1");
            byte[] d = sha.digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.UTF_8));
            accept = Base64.encodeToString(d, Base64.NO_WRAP);
        } catch (Exception e) {
            return;
        }
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                + accept + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.flush();
        // Pings every 20 s keep a live phone talking; a silent one is dropped.
        sock.setSoTimeout(60000);
        Client c = new Client(sock, out);
        clients.add(c);
        try {
            readFrames(c, in);
        } catch (IOException ignored) {
            // closed
        } finally {
            clients.remove(c);
            leave(c);
            closeQuietly(sock);
        }
    }

    private static void readFrames(Client c, InputStream in) throws IOException {
        DataInputStream d = new DataInputStream(in);
        ByteArrayOutputStream frag = new ByteArrayOutputStream();
        int fragOp = 0x1;
        while (true) {
            int b0 = d.readUnsignedByte();
            int b1 = d.readUnsignedByte();
            boolean fin = (b0 & 0x80) != 0;
            int op = b0 & 0x0f;
            boolean masked = (b1 & 0x80) != 0;
            long len = b1 & 0x7f;
            if (len == 126) len = d.readUnsignedShort();
            else if (len == 127) len = d.readLong();
            if (len < 0 || len > MAX) throw new IOException("message too big");
            byte[] mask = new byte[4];
            if (masked) d.readFully(mask);
            byte[] p = new byte[(int) len];
            d.readFully(p);
            if (masked) for (int i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
            c.alive = true;

            if (op == 0x8) { // close
                c.sendRaw(0x8, new byte[0]);
                return;
            }
            if (op == 0x9) { // ping
                byte[] pong = p.length > 125 ? java.util.Arrays.copyOf(p, 125) : p;
                c.sendRaw(0xA, pong);
                continue;
            }
            if (op == 0xA) continue; // pong
            if (op == 0x1 || op == 0x2) {
                frag.reset();
                fragOp = op;
            } else if (op != 0x0) {
                continue; // unknown
            }
            frag.write(p);
            if (frag.size() > MAX) throw new IOException("message too big");
            if (fin) {
                if (fragOp == 0x1) onText(c, new String(frag.toByteArray(), StandardCharsets.UTF_8));
                frag.reset();
            }
        }
    }

    private static void onText(Client c, String text) {
        if (c.room == null) {
            try {
                JSONObject m = new JSONObject(text);
                String join = m.has("join") ? m.optString("join", "") : "";
                if (join.length() > 0 && join.length() <= 64) {
                    String role = m.optString("role", "audience");
                    c.role = role.length() > 20 ? role.substring(0, 20) : role;
                    synchronized (rooms) {
                        Set<Client> set = rooms.get(join);
                        if (set == null) {
                            set = Collections.newSetFromMap(new ConcurrentHashMap<Client, Boolean>());
                            rooms.put(join, set);
                        }
                        c.room = join;
                        set.add(c);
                    }
                    announce(join);
                }
            } catch (JSONException ignored) {
                // not a join
            }
            return;
        }
        Set<Client> set;
        synchronized (rooms) {
            set = rooms.get(c.room);
        }
        if (set == null) return;
        for (Client other : set) if (other != c) other.send(text);
    }

    private static void announce(String room) {
        Set<Client> set;
        synchronized (rooms) {
            set = rooms.get(room);
        }
        if (set == null) return;
        for (Client me : set) {
            try {
                JSONObject counts = new JSONObject();
                int total = 0;
                for (Client c : set) {
                    if (c == me || c.role == null) continue;
                    total++;
                    counts.put(c.role, counts.optInt(c.role, 0) + 1);
                }
                counts.put("total", total);
                JSONObject msg = new JSONObject();
                msg.put("peers", counts);
                me.send(msg.toString());
            } catch (JSONException ignored) {
            }
        }
    }

    private static void leave(Client c) {
        String room = c.room;
        if (room == null) return;
        boolean empty;
        synchronized (rooms) {
            Set<Client> set = rooms.get(room);
            if (set == null) return;
            set.remove(c);
            empty = set.isEmpty();
            if (empty) rooms.remove(room);
        }
        c.room = null;
        if (!empty) announce(room);
    }

    /** Drop phones that went away without saying goodbye (screen off, left the Wi-Fi). */
    private static void ping() {
        for (Client c : clients) {
            if (!c.alive) {
                closeQuietly(c.sock);
                continue;
            }
            c.alive = false;
            c.sendRaw(0x9, new byte[0]);
        }
    }

    // ------------------------------------------------------------ addresses

    /** This device's addresses on the hotspot / Wi-Fi (mobile data addresses are useless to phones nearby). */
    public static List<String> lanAddresses() {
        List<String> wifi = new ArrayList<>();
        List<String> other = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> all = NetworkInterface.getNetworkInterfaces();
            if (all == null) return wifi;
            for (NetworkInterface ni : Collections.list(all)) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String name = ni.getName().toLowerCase(Locale.ROOT);
                if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("tun") || name.startsWith("dummy") || name.startsWith("p2p")) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress() || a.isLinkLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    // Hotspot first (ap0, swlan0, wlan1…), then Wi-Fi, then the rest (USB / Ethernet).
                    if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("wlan") || name.startsWith("softap")) wifi.add(ip);
                    else other.add(ip);
                }
            }
        } catch (Exception ignored) {
        }
        wifi.addAll(other);
        return wifi;
    }

    private static void closeQuietly(java.io.Closeable c) {
        try {
            c.close();
        } catch (Exception ignored) {
        }
    }

}
