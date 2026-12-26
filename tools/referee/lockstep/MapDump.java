import java.lang.reflect.*; import java.util.*;
public class MapDump {
  public static void main(String[] a) throws Exception {
    Class.forName("ab").getMethod("a").invoke(null);
    Class.forName("yv").getMethod("a").invoke(null);
    Class<?> hb = Class.forName("hb"); Object reg = hb.getField("U").get(null);
    Method getId = null; for (Method m : hb.getDeclaredMethods()) if (m.getName().equals("b") && m.getParameterCount()==1 && m.getParameterTypes()[0]==Object.class) getId = m;
    Class<?> cdq = Class.forName("cdq"), cow = Class.forName("cow"), cou = Class.forName("cou$a"), djc = Class.forName("djc");
    Method sm = cdq.getMethod("m"); Method gs = cow.getMethod("a"); Method rid = cdq.getMethod("i", Class.forName("cov"));
    Field mc = cou.getDeclaredField("j"); mc.setAccessible(true); Field id = djc.getDeclaredField("al"); id.setAccessible(true);
    StringBuilder sb = new StringBuilder();
    for (Object b : (Iterable<?>) reg) {
      String name = String.valueOf(getId.invoke(reg, b));
      for (Object s : (List<?>) gs.invoke(sm.invoke(b))) {
        String st = String.valueOf(s); int br = st.indexOf('[');
        sb.append(rid.invoke(null, s)).append('\t').append(name).append('\t').append(br<0?"":st.substring(br+1, st.length()-1)).append('\t').append(id.get(mc.get(s))).append('\n');
      }
    }
    System.out.print(sb);
  }
}
