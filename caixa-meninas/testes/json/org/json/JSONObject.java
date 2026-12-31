package org.json;

import java.util.LinkedHashMap;
import java.util.Map;

/** Só para os testes: o pedaço do org.json do Android que Cloudflare.java usa, com as mesmas manias (optString de null dá "null"). */
public class JSONObject {
    public static final Object NULL = new Object() { @Override public String toString() { return "null"; } };
    final Map<String, Object> m = new LinkedHashMap<>();
    public JSONObject() { }
    public JSONObject(String t) throws JSONException { Leitor r = new Leitor(t); Object o = r.valor(); if (!(o instanceof JSONObject)) throw new JSONException("não é objeto"); m.putAll(((JSONObject) o).m); }
    public JSONObject put(String k, Object v) { if (v == null) m.remove(k); else m.put(k, v); return this; }
    public JSONObject put(String k, int v) { m.put(k, v); return this; }
    public JSONObject put(String k, long v) { m.put(k, v); return this; }
    public JSONObject put(String k, boolean v) { m.put(k, v); return this; }
    public Object opt(String k) { return m.get(k); }
    public Object get(String k) throws JSONException { Object o = m.get(k); if (o == null) throw new JSONException("No value for " + k); return o; }
    public boolean isNull(String k) { Object o = m.get(k); return o == null || o == NULL; }
    public boolean has(String k) { return m.containsKey(k); }
    public String getString(String k) throws JSONException { return String.valueOf(get(k)); }
    public String optString(String k) { return optString(k, ""); }
    public String optString(String k, String p) { Object o = m.get(k); return o == null ? p : String.valueOf(o); }
    public boolean optBoolean(String k) { return Boolean.TRUE.equals(m.get(k)); }
    public int optInt(String k) { return optInt(k, 0); }
    public int optInt(String k, int p) { Object o = m.get(k); return o instanceof Number ? ((Number) o).intValue() : p; }
    public long optLong(String k) { Object o = m.get(k); return o instanceof Number ? ((Number) o).longValue() : 0; }
    public JSONObject optJSONObject(String k) { Object o = m.get(k); return o instanceof JSONObject ? (JSONObject) o : null; }
    public JSONArray optJSONArray(String k) { Object o = m.get(k); return o instanceof JSONArray ? (JSONArray) o : null; }
    public JSONObject getJSONObject(String k) throws JSONException { Object o = get(k); if (o instanceof JSONObject) return (JSONObject) o; throw new JSONException("não é objeto"); }
    public JSONArray getJSONArray(String k) throws JSONException { Object o = get(k); if (o instanceof JSONArray) return (JSONArray) o; throw new JSONException("não é lista"); }
    static String texto(Object o) { return o instanceof String ? aspas((String) o) : String.valueOf(o); }
    static String aspas(String t) { return '"' + t.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + '"'; }
    @Override public String toString() { StringBuilder s = new StringBuilder("{"); for (Map.Entry<String, Object> x : m.entrySet()) { if (s.length() > 1) s.append(','); s.append(aspas(x.getKey())).append(':').append(texto(x.getValue())); } return s.append('}').toString(); }

    private static final class Leitor {
        final String t; int i;
        Leitor(String t) { this.t = t; }
        void pula() { while (i < t.length() && t.charAt(i) <= ' ') i++; }
        char ve() throws JSONException { pula(); if (i >= t.length()) throw new JSONException("acabou antes"); return t.charAt(i); }
        void quer(char c) throws JSONException { if (ve() != c) throw new JSONException("esperava " + c); i++; }
        Object valor() throws JSONException {
            char c = ve();
            if (c == '{') { JSONObject o = new JSONObject(); i++; if (ve() == '}') { i++; return o; } while (true) { String k = str(); quer(':'); o.m.put(k, valor()); if (ve() == ',') { i++; continue; } quer('}'); return o; } }
            if (c == '[') { JSONArray a = new JSONArray(); i++; if (ve() == ']') { i++; return a; } while (true) { a.l.add(valor()); if (ve() == ',') { i++; continue; } quer(']'); return a; } }
            if (c == '"') return str();
            int de = i;
            while (i < t.length() && ",]} \n\r\t".indexOf(t.charAt(i)) < 0) i++;
            String s = t.substring(de, i);
            if (s.equals("true")) return true;
            if (s.equals("false")) return false;
            if (s.equals("null")) return NULL;
            try { if (s.matches("-?\\d{1,9}")) return Integer.valueOf(s); if (s.matches("-?\\d+")) return Long.valueOf(s); return Double.valueOf(s); } catch (NumberFormatException e) { throw new JSONException("valor estranho"); }
        }
        String str() throws JSONException {
            quer('"');
            StringBuilder s = new StringBuilder();
            while (true) {
                if (i >= t.length()) throw new JSONException("texto aberto");
                char c = t.charAt(i++);
                if (c == '"') return s.toString();
                if (c != '\\') { s.append(c); continue; }
                char e = t.charAt(i++);
                if (e == 'u') { s.append((char) Integer.parseInt(t.substring(i, i + 4), 16)); i += 4; } else s.append(e == 'n' ? '\n' : e == 't' ? '\t' : e == 'r' ? '\r' : e);
            }
        }
    }
}
