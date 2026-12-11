// Compile together with floating-pet-win.cs using /main:HakimiFloatingPetWin.GeometryHarness.
using System;
using System.Globalization;
namespace HakimiFloatingPetWin {
    static class GeometryHarness {
        static void Main(string[] args) {
            int size = int.Parse(args[0]); double scale = double.Parse(args[1], CultureInfo.InvariantCulture);
            int w = (int)Math.Round(Math.Max(432, Math.Round(size * 1.5) + 56) * scale);
            int h = (int)Math.Round((size + 104) * scale);
            RECT work = new RECT { Left = -1920, Top = -100, Right = 0, Bottom = 980 };
            MovementLimits b = PetGeometry.Limits(work, size, w, h, scale, false);
            if (args.Length > 2 && args[2] == "drag") {
                var press = new POINT { X = -240, Y = -72 };
                int near = (int)Math.Ceiling(5 * scale) - 1;
                int far = near + 1;
                int diagonal = (int)Math.Ceiling(4 * scale);
                Console.WriteLine(string.Join(",", new[] {
                    PetGeometry.HasDragMotion(press, press, scale),
                    PetGeometry.HasDragMotion(press, new POINT { X = press.X - near, Y = press.Y }, scale),
                    PetGeometry.HasDragMotion(press, new POINT { X = press.X, Y = press.Y + far }, scale),
                    PetGeometry.HasDragMotion(press, new POINT { X = press.X + diagonal, Y = press.Y - diagonal }, scale)
                }));
                return;
            }
            if (args.Length > 2) {
                RECT offsets = PetGeometry.Visual(size, w, h, scale, false);
                RECT visible = new RECT { Left = work.Right - offsets.Width, Right = work.Right, Top = 0, Bottom = 100 };
                Console.WriteLine(PetGeometry.DockSide(work, visible, 0, scale, true) + "," +
                    PetGeometry.DockSide(work, visible, 6.3, scale, true) + "," +
                    PetGeometry.DockTarget(work, size, w, scale, "left") + "," + PetGeometry.DockTarget(work, size, w, scale, "right"));
                return;
            }
            Console.WriteLine(b.MinX + "," + b.MaxX + "," + b.MinY + "," + b.MaxY);
        }
    }
}
