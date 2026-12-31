package br.caixameninas.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Resumo e histórico que o app gera sozinho, no próprio celular. Quem confere a hora é a Vigia e a abertura do app.
 * O arquivo fica no app (a lista da tela) e vai uma cópia para Downloads. O texto é montado em Relato.java.
 */
final class Entregas {
    static final String[] TIPOS = {"resumo", "historico"};
    private static final int AVISO = 4;
    private static final long DIA = 86400000L;
    /** Texto maior que isto não cabe no Compartilhar do Android: vai como arquivo. */
    private static final int CABE = 50000;
    private static final String NOME = "caixa-das-meninas-(resumo|historico)-[0-9-]+(-agora)?\\.txt";

    private static SharedPreferences pref(Context c) { return c.getSharedPreferences("entregas", Context.MODE_PRIVATE); }
    private static File pasta(Context c) { return new File(c.getFilesDir(), "entregas"); }
    static boolean ligada(Context c) { for (String t : TIPOS) if (pref(c).getBoolean(t + ".liga", false)) return true; return false; }
    private static int dias(Context c, String t) { return pref(c).getInt(t + ".dias", t.equals("resumo") ? 7 : 30); }
    /** Quantos dias o histórico cobre; 0 é tudo. */
    private static int dura(Context c) { return pref(c).getInt("historico.dura", 30); }
    private static int semana(Context c, String t) { return pref(c).getInt(t + ".semana", 0); }
    private static int hora(Context c, String t) { return pref(c).getInt(t + ".hora", 9); }
    private static Relato relato(Context c) { return new Relato(ZoneId.systemDefault(), Cadastro.nomes(c)); }
    private static long proxima(Context c, String t) { SharedPreferences p = pref(c); return relato(c).proxima(p.getLong(t + ".base", 0), dias(c, t), semana(c, t), hora(c, t), p.getLong(t + ".ate", 0) == 0); }

    private static String tipo(String t) throws Exception { for (String x : TIPOS) if (x.equals(t)) return x; throw new Exception("Pedido desconhecido."); }

    static JSONObject estado(Context c) throws Exception {
        SharedPreferences p = pref(c);
        JSONObject o = new JSONObject();
        for (String t : TIPOS) {
            JSONObject x = new JSONObject().put("liga", p.getBoolean(t + ".liga", false)).put("dias", dias(c, t)).put("semana", semana(c, t)).put("hora", hora(c, t))
                    .put("erro", p.getString(t + ".erro", "")).put("erroQuando", p.getLong(t + ".erroQuando", 0)).put("proxima", p.getBoolean(t + ".liga", false) ? proxima(c, t) : 0);
            if (t.equals("historico")) x.put("dura", dura(c));
            o.put(t, x);
        }
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return o.put("avisa", nm.areNotificationsEnabled()).put("lista", lista(c));
    }

    private static JSONArray lista(Context c) throws Exception {
        File[] l = pasta(c).listFiles((d, n) -> n.matches(NOME));
        List<File> f = new ArrayList<>(Arrays.asList(l == null ? new File[0] : l));
        f.sort((a, b) -> a.lastModified() != b.lastModified() ? Long.compare(b.lastModified(), a.lastModified()) : b.getName().compareTo(a.getName()));
        JSONArray s = new JSONArray();
        for (File x : f) s.put(new JSONObject().put("nome", x.getName()).put("tipo", x.getName().contains("-resumo-") ? "resumo" : "historico").put("auto", !x.getName().endsWith("-agora.txt")).put("quando", x.lastModified()).put("copia", pref(c).contains("uri." + x.getName())));
        return s;
    }

    /** Só muda o que veio. Ligar começa a contar de agora. */
    static synchronized JSONObject ajustar(Context c, JSONObject a) throws Exception {
        String t = tipo(a.getString("tipo"));
        SharedPreferences.Editor e = pref(c).edit();
        faixa(e, a, t, "dias", 1, 365);
        faixa(e, a, t, "semana", 0, 7);
        faixa(e, a, t, "hora", 0, 23);
        if (t.equals("historico")) faixa(e, a, t, "dura", 0, 3650);
        if (a.has("liga")) {
            boolean liga = a.getBoolean("liga");
            if (liga && !pref(c).getBoolean(t + ".liga", false)) e.putLong(t + ".base", System.currentTimeMillis()).remove(t + ".ate");
            e.putBoolean(t + ".liga", liga).remove(t + ".erro").remove(t + ".erroQuando");
        }
        e.commit();
        Vigia.agendar(c);
        return estado(c);
    }
    private static void faixa(SharedPreferences.Editor e, JSONObject a, String t, String k, int min, int max) throws Exception {
        if (!a.has(k)) return;
        int v = a.getInt(k);
        if (v < min || v > max) throw new Exception("Valor fora do permitido.");
        e.putInt(t + "." + k, v);
    }

    // ------------------------------------------------------------------ gerar
    /** Chamada de tempos em tempos e ao abrir o app. Uma vez por hora marcada; se falhar, a marca não anda e a próxima passada tenta de novo. */
    static synchronized void vigiar(Context c) {
        SharedPreferences p = pref(c);
        if (Rede.pref(c).getLong("silencio", 0) > System.currentTimeMillis()) return; // gera e avisa quando o silêncio acabar
        JSONObject dados = null;
        List<String> prontos = new ArrayList<>();
        for (String t : TIPOS) {
            long agora = System.currentTimeMillis(), base = p.getLong(t + ".base", 0);
            if (!p.getBoolean(t + ".liga", false)) continue;
            if (base > agora) { p.edit().putLong(t + ".base", agora).commit(); continue; } // o relógio do celular voltou
            if (proxima(c, t) > agora) continue;
            try {
                if (dados == null) dados = Rede.pedir(c, "GET", "/exportar", null);
                long antes = p.getLong(t + ".ate", 0), ate = dados.getLong("feito"), marca = relato(c).marcada(base, dias(c, t), semana(c, t), hora(c, t), antes == 0, agora), desde;
                // o resumo continua de onde o anterior parou; o histórico também, se ele cobre o intervalo inteiro
                if (t.equals("resumo")) desde = antes > 0 ? antes : ate - dias(c, t) * DIA;
                else { desde = doHistorico(c, ate); if (antes > 0 && desde > 0 && dura(c) >= dias(c, t)) desde = Math.min(desde, antes); }
                String nome = "caixa-das-meninas-" + t + "-" + carimbo(marca, "yyyy-MM-dd-HH-mm") + ".txt", texto = texto(c, t, dados, desde, ate);
                guardar(c, nome, texto);
                p.edit().putLong(t + ".base", marca).putLong(t + ".ate", ate).remove(t + ".erro").remove(t + ".erroQuando").commit(); // antes da cópia e do aviso: não repete
                copiar(c, nome, texto);
                prontos.add(t);
            } catch (Exception e) {
                p.edit().putString(t + ".erro", e.getMessage() == null ? "o celular não disse o motivo." : e.getMessage()).putLong(t + ".erroQuando", agora).commit();
            }
        }
        if (!prontos.isEmpty()) avisar(c, prontos);
    }

    /** Pedido na tela: cobre os últimos dias e não mexe na próxima entrega. Devolve o nome do arquivo. */
    static synchronized String agora(Context c, String tipo) throws Exception {
        String t = tipo(tipo);
        JSONObject d = Rede.pedir(c, "GET", "/exportar", null);
        long ate = d.getLong("feito");
        String nome = "caixa-das-meninas-" + t + "-" + carimbo(System.currentTimeMillis(), "yyyy-MM-dd-HH-mm-ss") + "-agora.txt", texto = texto(c, t, d, t.equals("resumo") ? ate - dias(c, t) * DIA : doHistorico(c, ate), ate);
        guardar(c, nome, texto);
        copiar(c, nome, texto);
        return nome;
    }

    private static long doHistorico(Context c, long ate) { return dura(c) == 0 ? 0 : ate - dura(c) * DIA; }
    private static String carimbo(long t, String f) { return DateTimeFormatter.ofPattern(f).format(Instant.ofEpochMilli(t).atZone(ZoneId.systemDefault())); }
    private static int numero(String id) { try { return Integer.parseInt(id.substring(1)); } catch (Exception e) { return 1; } }

    private static String texto(Context ctx, String t, JSONObject d, long desde, long ate) throws Exception {
        Relato.Caixa c = new Relato.Caixa();
        JSONArray r = d.getJSONArray("recados"), k = d.getJSONArray("consensos"), a = d.getJSONArray("assuntos");
        for (int i = 0; i < r.length(); i++) {
            JSONObject x = r.getJSONObject(i);
            JSONArray q = x.getJSONArray("para");
            List<String> para = new ArrayList<>();
            for (int j = 0; j < q.length(); j++) para.add(q.getString(j));
            c.recados.add(new Relato.Recado(x.getInt("n"), x.getString("assunto_id"), x.optString("titulo"), x.getString("autor"), para, x.optString("texto"), x.getLong("quando")));
        }
        for (int i = 0; i < k.length(); i++) {
            JSONObject x = k.getJSONObject(i);
            c.consensos.add(new Relato.Consenso(numero(x.getString("id")), x.optString("titulo"), x.optString("por"), x.optString("estado"), x.optBoolean("respondida"), x.optString("proposta"), x.optString("vai_ao_ar"), x.optString("sem_volta"), x.optString("resposta"), x.optLong("quando"), x.optLong("decidido")));
        }
        for (int i = 0; i < a.length(); i++) { JSONObject x = a.getJSONObject(i); c.assuntos.add(x.getString("id")); if (x.optBoolean("fechado")) c.fechados.add(x.getString("id")); }
        return t.equals("resumo") ? relato(ctx).resumo(c, desde, ate) : relato(ctx).historico(c, desde, ate);
    }

    /** Escreve ao lado e troca o nome no fim: arquivo pela metade não aparece na lista. */
    private static void guardar(Context c, String nome, String texto) throws Exception {
        File p = pasta(c), meio = new File(p, "meio.tmp");
        if (!p.isDirectory() && !p.mkdirs()) throw new IOException("Não consegui criar a pasta no celular.");
        try (OutputStream o = new FileOutputStream(meio)) { o.write(texto.getBytes("UTF-8")); }
        if (!meio.renameTo(new File(p, nome))) throw new IOException("Não consegui guardar o arquivo no celular.");
    }

    private static void copiar(Context c, String nome, String texto) {
        try { pref(c).edit().putString("uri." + nome, String.valueOf(downloads(c, nome, texto))).commit(); }
        catch (Exception e) { /* o arquivo do app está guardado; a tela diz que não há cópia */ }
    }

    /** Guarda em Downloads. Antes do Android 10 vai para a pasta do app, e não há endereço para devolver. */
    static Uri downloads(Context c, String nome, String conteudo) throws Exception {
        byte[] b = conteudo.getBytes("UTF-8");
        if (Build.VERSION.SDK_INT < 29) {
            try (OutputStream o = new FileOutputStream(new File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), nome))) { o.write(b); }
            return null;
        }
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, nome);
        v.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        Uri u = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("Sem acesso à pasta Downloads.");
        try (OutputStream o = c.getContentResolver().openOutputStream(u)) { if (o == null) throw new IOException("Sem acesso à pasta Downloads."); o.write(b); }
        return u;
    }

    private static void avisar(Context c, List<String> prontos) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("entregas", "Resumo e histórico prontos", NotificationManager.IMPORTANCE_DEFAULT));
        Intent i = new Intent(c, MainActivity.class).putExtra("tela", "entregas").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        nm.notify(AVISO, new Notification.Builder(c, "entregas").setSmallIcon(R.drawable.ic_caixa).setContentTitle(c.getString(R.string.app_name))
                .setContentText(prontos.size() == 2 ? "O resumo e o histórico da conversa estão prontos." : prontos.get(0).equals("resumo") ? "O resumo da conversa está pronto." : "O histórico da conversa está pronto.").setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 5, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
    }

    // ------------------------------------------------------------------ ler, compartilhar, apagar
    private static File arquivo(Context c, String nome) throws Exception {
        File f = new File(pasta(c), nome);
        if (!nome.matches(NOME) || !f.isFile()) throw new Exception("Este arquivo não está mais no app.");
        return f;
    }
    static String ler(Context c, String nome) throws Exception { return Rede.ler(new FileInputStream(arquivo(c, nome))); }

    static void apagar(Context c, String nome) throws Exception {
        if (!arquivo(c, nome).delete()) throw new Exception("O celular não deixou apagar.");
        pref(c).edit().remove("uri." + nome).apply();
    }

    static Intent compartilhar(Context c, String nome) throws Exception {
        String t = ler(c, nome);
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, t.split("\r\n", 2)[0]);
        if (t.length() <= CABE) i.putExtra(Intent.EXTRA_TEXT, t);
        else {
            if (Build.VERSION.SDK_INT < 29) throw new Exception("Este texto é grande demais para compartilhar neste Android.");
            Uri u = null;
            String g = pref(c).getString("uri." + nome, "");
            if (g.startsWith("content:")) try (java.io.InputStream s = c.getContentResolver().openInputStream(Uri.parse(g))) { if (s != null) u = Uri.parse(g); } catch (Exception e) { /* apagaram a cópia de Downloads: faz outra */ }
            if (u == null) { u = downloads(c, nome, t); pref(c).edit().putString("uri." + nome, u.toString()).apply(); }
            i.putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setClipData(ClipData.newRawUri(nome, u));
        }
        return Intent.createChooser(i, "Compartilhar");
    }
}
