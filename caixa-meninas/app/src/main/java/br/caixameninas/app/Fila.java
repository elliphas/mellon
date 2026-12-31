package br.caixameninas.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/**
 * Atualiza ou instala vários apps, um após o outro. Com o Shizuku pronto, sem a confirmação do Android; sem ele, pelo instalador comum.
 * A página manda só as pastas dos apps: o endereço, o arquivo e o comando são daqui. Nada é desinstalado e nenhuma versão menor entra.
 * O andamento vai para a página em caixaEvento('fila', ...), e o resultado fica guardado, porque este app fecha ao se atualizar.
 */
final class Fila implements Runnable {
    private static volatile Fila atual;
    private static final long ESPERA = 300_000, AVISO = 9_000;
    private final MainActivity tela;
    private final Context c;
    private final List<String> ids;
    private final JSONArray feitos = new JSONArray();
    private volatile boolean parar;
    private volatile JSONObject agora = new JSONObject();
    private volatile int i;
    private long avisei;
    // a instalação comum em andamento
    private volatile int sessao = -1;
    private volatile String tipo = "", erro = "";
    private volatile boolean perguntou;

    private Fila(MainActivity tela, List<String> ids) { this.tela = tela; c = tela.getApplicationContext(); this.ids = ids; }

    static boolean rodando() { return atual != null; }
    static void livre() throws Exception { if (rodando()) throw new Exception("Há uma fila de atualização em andamento. Espere terminar ou cancele a fila."); }

    static synchronized void comecar(MainActivity tela, List<String> pedidos) throws Exception {
        livre();
        if (pedidos.isEmpty()) throw new Exception("Marque pelo menos um app.");
        for (String id : pedidos) if (tela.doApp(Apps.achar(tela, id)).ocupado()) throw new Exception("Já há um download em andamento. Espere terminar e comece de novo.");
        Atualizar meu = tela.doApp(Apps.achar(tela, Apps.MEU));
        if (!ComShizuku.pronto() && !meu.podeInstalar()) { meu.pedirPermissao(); throw new Exception("Permita instalar por este app, volte e toque de novo."); }
        atual = new Fila(tela, PlanoFila.ordem(pedidos, Apps.MEU));
        new Thread(atual, "fila").start();
    }
    static void cancelar() { Fila f = atual; if (f != null) f.parar = true; }

    static JSONObject estado(Context c) throws Exception {
        Fila f = atual;
        if (f != null) return new JSONObject().put("rodando", true).put("agora", f.agora);
        String s = pref(c).getString("ultima", "");
        if (s.isEmpty()) return new JSONObject().put("rodando", false);
        JSONObject u = new JSONObject(s);
        JSONArray l = u.getJSONArray("resultados");
        for (int k = 0; k < l.length(); k++) { // este app fechou para se atualizar: quem responde é a versão que ficou
            JSONObject x = l.getJSONObject(k);
            if (!x.getString("estado").equals("indo")) continue;
            JSONObject a = Apps.local(c, Apps.achar(c, x.getString("id")));
            boolean foi = a.getLong("codigo") >= x.getLong("codigo");
            x.put("estado", foi ? "feito" : "falhou").put("versao", a.getString("instalada")).put("motivo", foi ? "" : "a versão instalada continua a mesma");
            u.put("fim", true);
        }
        return new JSONObject().put("rodando", false).put("ultima", u);
    }
    private static SharedPreferences pref(Context c) { return c.getSharedPreferences("fila", Context.MODE_PRIVATE); }

    /** Porcentagem do download. Falso se o download não é da fila. */
    static boolean progresso(Atualizar de, int pct) {
        Fila f = atual;
        if (f == null || de.antiga || f.i >= f.ids.size() || !f.ids.get(f.i).equals(de.id)) return false;
        f.diz("baixando", "pct", pct / 10 * 10);
        return true;
    }
    /** Resposta do instalador do Android a uma sessão da fila. */
    static void recebeu(int sessao, String tipo, String erro) {
        Fila f = atual;
        if (f == null || f.sessao != sessao) return; // cancelada ou vencida
        if (tipo.equals("perguntar")) { f.perguntou = true; f.diz("confirme"); return; }
        f.erro = erro;
        f.tipo = tipo;
    }

    @Override public void run() {
        try {
            tela.acordada(true);
            for (i = 0; i < ids.size(); i++) {
                JSONObject r = new JSONObject().put("id", ids.get(i)).put("nome", Apps.nome(c, Apps.achar(c, ids.get(i))));
                if (parar) r.put("estado", "cancelado");
                else try { um(r); } catch (Exception e) {
                    if (parar) r.put("estado", "cancelado"); else r.put("estado", "falhou").put("motivo", Atualizar.msg(e).replaceAll("[.\\s]+$", ""));
                }
                feitos.put(r);
                guardar(false, null);
                diz("item", "resultado", r);
            }
        } catch (Exception e) { /* só o JSON lança aqui */ } finally {
            guardar(true, null);
            JSONObject u = MainActivity.obj("fase", "fim", "resultados", feitos, "cancelada", parar);
            atual = null;
            tela.acordada(false);
            tela.evento("fila", u);
        }
    }

    private void um(JSONObject r) throws Exception {
        String[] app = Apps.achar(c, ids.get(i));
        boolean meu = app[0].equals(Apps.MEU);
        Atualizar a = tela.doApp(app);
        if (meu) { avisei = SystemClock.elapsedRealtime(); diz("proprio", "resultados", new JSONArray(feitos.toString())); } else diz("baixando", "pct", 0);
        JSONObject j = a.consultar();
        int nova = j.optInt("versionCode");
        r.put("versao", j.optString("versionName"));
        if (nova <= 0) throw new Exception("a versão publicada veio sem número");
        if (a.versaoInstalada() >= nova) { r.put("estado", "nada"); return; }
        a.obter(j, () -> parar);
        a.conferir(j);
        // quem ouve precisa de tempo para saber que o app vai fechar, e para cancelar
        while (meu && !parar && SystemClock.elapsedRealtime() - avisei < AVISO) SystemClock.sleep(200);
        if (parar) { r.put("estado", "cancelado"); return; }
        diz("instalando");
        if (meu) guardar(false, new JSONObject(r.toString()).put("estado", "indo").put("codigo", nova));
        if (ComShizuku.pronto() && a.semConfirmacao(j)) {
            String s = ComShizuku.instalar(c, a.arquivoApk());
            if (a.versaoInstalada() == nova) { a.limpar(); r.put("estado", "feito"); return; }
            if (!PlanoFila.caiParaAndroid(s)) throw new Exception(PlanoFila.motivo(s));
            if (parar) { r.put("estado", "cancelado"); return; }
        }
        if (!a.podeInstalar()) throw new Exception("falta permitir, nos ajustes do Android, que este app instale outros");
        comum(a, nova, r);
    }

    /** O caminho de sempre: o Android pode pedir a confirmação da pessoa. */
    private void comum(Atualizar a, int nova, JSONObject r) throws Exception {
        tipo = erro = "";
        perguntou = false;
        try {
            a.instalarAgora(true, s -> sessao = s);
            long ate = SystemClock.elapsedRealtime() + ESPERA;
            // cancelar larga a pergunta que está na tela, mas não corta uma instalação já começada
            while (tipo.isEmpty() && !(parar && perguntou) && SystemClock.elapsedRealtime() < ate) SystemClock.sleep(200);
            String t = tipo;
            int s = sessao;
            sessao = -1;
            if (t.isEmpty() || t.equals("prazo")) try { c.getPackageManager().getPackageInstaller().abandonSession(s); } catch (Exception e) { /* já acabou */ }
            if (t.equals("feita") || a.versaoInstalada() == nova) { a.limpar(); r.put("estado", "feito"); }
            else if (t.isEmpty() && parar) r.put("estado", "cancelado");
            else r.put("estado", "falhou").put("motivo", t.equals("cancelada") ? "você não confirmou, ou o Android cancelou" : t.isEmpty() ? "ninguém confirmou em 5 minutos" : erro.replaceAll("[.\\s]+$", ""));
        } finally { sessao = -1; }
    }

    private void diz(String fase, Object... mais) {
        try {
            JSONObject o = MainActivity.obj(mais).put("fase", fase).put("n", i + 1).put("total", ids.size()).put("id", ids.get(i)).put("nome", Apps.nome(c, Apps.achar(c, ids.get(i))));
            if (!fase.equals("item")) agora = o;
            tela.evento("fila", o);
        } catch (Exception e) { /* só o andamento */ }
    }
    /** commit, e não apply: o Android encerra este app no meio da própria atualização. */
    private void guardar(boolean fim, JSONObject indo) {
        try {
            JSONArray l = new JSONArray(feitos.toString());
            if (indo != null) l.put(indo);
            pref(c).edit().putString("ultima", new JSONObject().put("quando", System.currentTimeMillis()).put("resultados", l).put("cancelada", parar).put("fim", fim).toString()).commit();
        } catch (Exception e) { /* o resumo falado continua valendo */ }
    }
}
