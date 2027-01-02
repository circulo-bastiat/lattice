// Drive.java -- #14818: mouse/keyboard/screenshot driver for the real client on a private Xvfb display (java Drive.java).
// stdin lines: "move x y" | "click x y" | "key <VK name>" | "type <text>" | "shot <file.png>" ; each answers "ok".
import java.awt.*; import java.awt.event.*; import java.io.*; import javax.imageio.ImageIO;
public class Drive {
  public static void main(String[] a) throws Exception {
    Robot r = new Robot(); var in = new BufferedReader(new InputStreamReader(System.in)); String l;
    while ((l = in.readLine()) != null) {
      String[] p = l.split(" ", 3);
      switch (p[0]) {
        case "move" -> r.mouseMove(Integer.parseInt(p[1]), Integer.parseInt(p[2]));
        case "click" -> { r.mouseMove(Integer.parseInt(p[1]), Integer.parseInt(p[2])); r.delay(300);
          r.mousePress(InputEvent.BUTTON1_DOWN_MASK); r.delay(120); r.mouseRelease(InputEvent.BUTTON1_DOWN_MASK); }
        case "key" -> { int k = KeyEvent.class.getField("VK_" + p[1]).getInt(null); r.keyPress(k); r.delay(120); r.keyRelease(k); }
        case "type" -> { // US layout; no clipboard (a paste was lost under software GL lag)
          String plain = "`1234567890-=[]\\;',./ ", shifted = "~!@#$%^&*()_+{}|:\"<>?";
          for (char ch : l.substring(5).toCharArray()) {
            int s = shifted.indexOf(ch); boolean shift = s >= 0 || Character.isUpperCase(ch);
            int k = KeyEvent.getExtendedKeyCodeForChar(Character.toUpperCase(s >= 0 ? plain.charAt(s) : ch));
            if (shift) r.keyPress(KeyEvent.VK_SHIFT); r.keyPress(k); r.delay(15); r.keyRelease(k); if (shift) r.keyRelease(KeyEvent.VK_SHIFT); r.delay(15);
          } }
        case "shot" -> ImageIO.write(r.createScreenCapture(new Rectangle(Integer.parseInt(p[1].split("x")[0]),
          Integer.parseInt(p[1].split("x")[1]))), "png", new File(p[2]));
      }
      System.out.println("ok");
    }
  }
}
