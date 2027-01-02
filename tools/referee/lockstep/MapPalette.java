import java.lang.reflect.*;
// #13616: real 1.18.2 MapColor: for every map byte 0..255 print the server's render colour (static djc.b(int) = getColorFromPackedId) and id->(rgb,byte).
public class MapPalette {
  public static void main(String[] a) throws Exception { try { run(); } catch (Throwable t) { Throwable r = t; while (r.getCause() != null) r = r.getCause(); System.out.println("ERR " + r + " " + java.util.Arrays.toString(r.getStackTrace())); } }
  static void run() throws Exception {
    Class.forName("ab").getMethod("a").invoke(null); Class.forName("yv").getMethod("a").invoke(null);
    Class<?> c = Class.forName("djc");
    Method pk = null, mb = null; for (Method x : c.getDeclaredMethods()) if (x.getName().equals("b") && x.getParameterCount()==1) { if (Modifier.isStatic(x.getModifiers())) pk = x; else mb = x; } StringBuilder sb = new StringBuilder();
    for (int b = 0; b < 256; b++) sb.append(b).append('\t').append(((Integer) pk.invoke(null, b)).intValue()).append('\n');
    Field am = c.getDeclaredField("am"); am.setAccessible(true); Field ak = c.getField("ak"), al = c.getField("al");
    Object[] arr = (Object[]) am.get(null);
    for (Object m : arr) if (m != null) { int id = al.getInt(m);
      for (int br = 0; br < 4; br++) { sb.append("C\t").append(id).append('\t').append(ak.getInt(m)).append('\t').append(br).append('\t').append(((Byte) mb.invoke(m, Class.forName("djc$a").getEnumConstants()[br])).intValue() & 255).append('\n'); } }
    System.out.print(sb);
  }
}
