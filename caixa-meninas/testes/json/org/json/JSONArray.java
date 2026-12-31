package org.json;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** Só para os testes: o pedaço do org.json do Android que Cloudflare.java usa. */
public class JSONArray {
    final List<Object> l = new ArrayList<>();
    public JSONArray() { }
    public JSONArray(Collection<?> c) { l.addAll(c); }
    public int length() { return l.size(); }
    public Object get(int i) throws JSONException { if (i < 0 || i >= l.size()) throw new JSONException("Index " + i); return l.get(i); }
    public JSONObject getJSONObject(int i) throws JSONException { Object o = get(i); if (o instanceof JSONObject) return (JSONObject) o; throw new JSONException("não é objeto"); }
    public JSONObject optJSONObject(int i) { return i < l.size() && l.get(i) instanceof JSONObject ? (JSONObject) l.get(i) : null; }
    public JSONArray put(Object o) { l.add(o); return this; }
    @Override public String toString() { StringBuilder s = new StringBuilder("["); for (Object o : l) { if (s.length() > 1) s.append(','); s.append(JSONObject.texto(o)); } return s.append(']').toString(); }
}
