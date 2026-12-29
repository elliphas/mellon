package com.google.mlkit.vision.text;
public class Text {
    public java.util.List<TextBlock> getTextBlocks() { return null; }
    public static class TextBlock { public java.util.List<Line> getLines() { return null; } }
    public static class Line { public java.util.List<Element> getElements() { return null; } }
    public static class Element { public String getText() { return null; } public android.graphics.Rect getBoundingBox() { return null; } public float getConfidence() { return 0; } }
}
