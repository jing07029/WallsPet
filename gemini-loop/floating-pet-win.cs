// Antigravity Hakimi Native Floating Pet Host for Windows 10 / 11
// Zero external dependencies: compiles with Windows built-in .NET Framework 4.x csc.exe
// and hosts the preinstalled Microsoft Edge WebView2 Runtime in borderless per-pixel transparent
// TopMost windows with adaptive input polling, multi-monitor support and alpha-mask click-through.

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace HakimiFloatingPetWin
{
    #region Win32 & COM Structs

    [StructLayout(LayoutKind.Sequential)]
    struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
        public int Width { get { return Right - Left; } }
        public int Height { get { return Bottom - Top; } }
    }

    [StructLayout(LayoutKind.Sequential)]
    struct POINT
    {
        public int X;
        public int Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MARGINS
    {
        public int Left;
        public int Right;
        public int Top;
        public int Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MONITORINFO
    {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct COREWEBVIEW2_COLOR
    {
        public byte A;
        public byte R;
        public byte G;
        public byte B;
    }

    #endregion

    #region WebView2 COM Interfaces (exact vtable layouts from Microsoft WebView2.h)

    [ComImport, Guid("4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler
    {
        [PreserveSig]
        int Invoke(int errorCode, [MarshalAs(UnmanagedType.Interface)] ICoreWebView2Environment result);
    }

    [ComImport, Guid("6c4819f3-c9b7-4260-8127-c9f5bde7f68c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2CreateCoreWebView2ControllerCompletedHandler
    {
        [PreserveSig]
        int Invoke(int errorCode, [MarshalAs(UnmanagedType.Interface)] ICoreWebView2Controller result);
    }

    [ComImport, Guid("b96d755e-0319-4e92-a296-23436f46a1fc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2Environment
    {
        [PreserveSig]
        int CreateCoreWebView2Controller(IntPtr parentWindow, ICoreWebView2CreateCoreWebView2ControllerCompletedHandler handler);
        [PreserveSig]
        int CreateWebResourceResponse(IntPtr content, int statusCode, [MarshalAs(UnmanagedType.LPWStr)] string reasonPhrase, [MarshalAs(UnmanagedType.LPWStr)] string headers, out IntPtr response);
        [PreserveSig]
        int get_BrowserVersionString([MarshalAs(UnmanagedType.LPWStr)] out string versionInfo);
        [PreserveSig]
        int add_NewBrowserVersionAvailable(IntPtr handler, out long token);
        [PreserveSig]
        int remove_NewBrowserVersionAvailable(long token);
    }

    [ComImport, Guid("4d00c0d1-9434-4eb6-8078-8697a560334f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2Controller
    {
        [PreserveSig] int get_IsVisible([MarshalAs(UnmanagedType.Bool)] out bool isVisible);
        [PreserveSig] int put_IsVisible([MarshalAs(UnmanagedType.Bool)] bool isVisible);
        [PreserveSig] int get_Bounds(out RECT bounds);
        [PreserveSig] int put_Bounds(RECT bounds);
        [PreserveSig] int get_ZoomFactor(out double zoomFactor);
        [PreserveSig] int put_ZoomFactor(double zoomFactor);
        [PreserveSig] int add_ZoomFactorChanged(IntPtr handler, out long token);
        [PreserveSig] int remove_ZoomFactorChanged(long token);
        [PreserveSig] int SetBoundsAndZoomFactor(RECT bounds, double zoomFactor);
        [PreserveSig] int MoveFocus(int reason);
        [PreserveSig] int add_MoveFocusRequested(IntPtr handler, out long token);
        [PreserveSig] int remove_MoveFocusRequested(long token);
        [PreserveSig] int add_GotFocus(IntPtr handler, out long token);
        [PreserveSig] int remove_GotFocus(long token);
        [PreserveSig] int add_LostFocus(IntPtr handler, out long token);
        [PreserveSig] int remove_LostFocus(long token);
        [PreserveSig] int add_AcceleratorKeyPressed(IntPtr handler, out long token);
        [PreserveSig] int remove_AcceleratorKeyPressed(long token);
        [PreserveSig] int get_ParentWindow(out IntPtr parentWindow);
        [PreserveSig] int put_ParentWindow(IntPtr parentWindow);
        [PreserveSig] int NotifyParentWindowPositionChanged();
        [PreserveSig] int Close();
        [PreserveSig] int get_CoreWebView2([MarshalAs(UnmanagedType.Interface)] out ICoreWebView2 coreWebView2);
    }

    [ComImport, Guid("c979903e-d4ca-4228-92eb-47ee3fa96eab"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2Controller2 : ICoreWebView2Controller
    {
        [PreserveSig] new int get_IsVisible([MarshalAs(UnmanagedType.Bool)] out bool isVisible);
        [PreserveSig] new int put_IsVisible([MarshalAs(UnmanagedType.Bool)] bool isVisible);
        [PreserveSig] new int get_Bounds(out RECT bounds);
        [PreserveSig] new int put_Bounds(RECT bounds);
        [PreserveSig] new int get_ZoomFactor(out double zoomFactor);
        [PreserveSig] new int put_ZoomFactor(double zoomFactor);
        [PreserveSig] new int add_ZoomFactorChanged(IntPtr handler, out long token);
        [PreserveSig] new int remove_ZoomFactorChanged(long token);
        [PreserveSig] new int SetBoundsAndZoomFactor(RECT bounds, double zoomFactor);
        [PreserveSig] new int MoveFocus(int reason);
        [PreserveSig] new int add_MoveFocusRequested(IntPtr handler, out long token);
        [PreserveSig] new int remove_MoveFocusRequested(long token);
        [PreserveSig] new int add_GotFocus(IntPtr handler, out long token);
        [PreserveSig] new int remove_GotFocus(long token);
        [PreserveSig] new int add_LostFocus(IntPtr handler, out long token);
        [PreserveSig] new int remove_LostFocus(long token);
        [PreserveSig] new int add_AcceleratorKeyPressed(IntPtr handler, out long token);
        [PreserveSig] new int remove_AcceleratorKeyPressed(long token);
        [PreserveSig] new int get_ParentWindow(out IntPtr parentWindow);
        [PreserveSig] new int put_ParentWindow(IntPtr parentWindow);
        [PreserveSig] new int NotifyParentWindowPositionChanged();
        [PreserveSig] new int Close();
        [PreserveSig] new int get_CoreWebView2([MarshalAs(UnmanagedType.Interface)] out ICoreWebView2 coreWebView2);
        [PreserveSig] int get_DefaultBackgroundColor(out COREWEBVIEW2_COLOR value);
        [PreserveSig] int put_DefaultBackgroundColor(COREWEBVIEW2_COLOR value);
    }

    [ComImport, Guid("e562e4f0-d7fa-43ac-8d71-c05150499f00"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2Settings
    {
        [PreserveSig] int get_IsScriptEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_IsScriptEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_IsWebMessageEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_IsWebMessageEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_AreDefaultScriptDialogsEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_AreDefaultScriptDialogsEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_IsStatusBarEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_IsStatusBarEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_AreDevToolsEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_AreDevToolsEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_AreDefaultContextMenusEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_AreDefaultContextMenusEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_AreHostObjectsAllowed([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_AreHostObjectsAllowed([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_IsZoomControlEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_IsZoomControlEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
        [PreserveSig] int get_IsBuiltInErrorPageEnabled([MarshalAs(UnmanagedType.Bool)] out bool value);
        [PreserveSig] int put_IsBuiltInErrorPageEnabled([MarshalAs(UnmanagedType.Bool)] bool value);
    }

    [ComImport, Guid("76eceacb-0462-4d94-ac83-423a6793775e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2
    {
        [PreserveSig] int get_Settings([MarshalAs(UnmanagedType.Interface)] out ICoreWebView2Settings settings);
        [PreserveSig] int get_Source([MarshalAs(UnmanagedType.LPWStr)] out string uri);
        [PreserveSig] int Navigate([MarshalAs(UnmanagedType.LPWStr)] string uri);
        [PreserveSig] int NavigateToString([MarshalAs(UnmanagedType.LPWStr)] string htmlContent);
        [PreserveSig] int add_NavigationStarting(IntPtr h, out long t);
        [PreserveSig] int remove_NavigationStarting(long t);
        [PreserveSig] int add_ContentLoading(IntPtr h, out long t);
        [PreserveSig] int remove_ContentLoading(long t);
        [PreserveSig] int add_SourceChanged(IntPtr h, out long t);
        [PreserveSig] int remove_SourceChanged(long t);
        [PreserveSig] int add_HistoryChanged(IntPtr h, out long t);
        [PreserveSig] int remove_HistoryChanged(long t);
        [PreserveSig] int add_NavigationCompleted(IntPtr h, out long t);
        [PreserveSig] int remove_NavigationCompleted(long t);
        [PreserveSig] int add_FrameNavigationStarting(IntPtr h, out long t);
        [PreserveSig] int remove_FrameNavigationStarting(long t);
        [PreserveSig] int add_FrameNavigationCompleted(IntPtr h, out long t);
        [PreserveSig] int remove_FrameNavigationCompleted(long t);
        [PreserveSig] int add_ScriptDialogOpening(IntPtr h, out long t);
        [PreserveSig] int remove_ScriptDialogOpening(long t);
        [PreserveSig] int add_PermissionRequested(IntPtr h, out long t);
        [PreserveSig] int remove_PermissionRequested(long t);
        [PreserveSig] int add_ProcessFailed(IntPtr h, out long t);
        [PreserveSig] int remove_ProcessFailed(long t);
        [PreserveSig] int AddScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string js, IntPtr h);
        [PreserveSig] int RemoveScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int ExecuteScript([MarshalAs(UnmanagedType.LPWStr)] string js, ICoreWebView2ExecuteScriptCompletedHandler h);
        [PreserveSig] int CapturePreview(int fmt, IntPtr stream, IntPtr h);
        [PreserveSig] int Reload();
        [PreserveSig] int PostWebMessageAsJson([MarshalAs(UnmanagedType.LPWStr)] string json);
        [PreserveSig] int PostWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] string str);
        [PreserveSig] int add_WebMessageReceived(ICoreWebView2WebMessageReceivedEventHandler h, out long t);
        [PreserveSig] int remove_WebMessageReceived(long t);
    }

    [ComImport, Guid("57213f19-00e6-49fa-8e07-898ea01ecbd2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2WebMessageReceivedEventHandler
    {
        [PreserveSig] int Invoke(ICoreWebView2 sender, ICoreWebView2WebMessageReceivedEventArgs args);
    }

    [ComImport, Guid("0f99a40c-e962-4207-9e92-e3d542eff849"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2WebMessageReceivedEventArgs
    {
        [PreserveSig] int get_Source([MarshalAs(UnmanagedType.LPWStr)] out string value);
        [PreserveSig] int get_WebMessageAsJson([MarshalAs(UnmanagedType.LPWStr)] out string value);
        [PreserveSig] int TryGetWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] out string value);
    }

    [ComImport, Guid("49511172-cc67-4bca-9923-137112f4c4cc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICoreWebView2ExecuteScriptCompletedHandler
    {
        [PreserveSig] int Invoke(int errorCode, [MarshalAs(UnmanagedType.LPWStr)] string result);
    }

    #endregion

    #region Win32 P/Invoke

    static class Native
    {
        public const int GWL_EXSTYLE = -20;
        public const long WS_EX_TOPMOST = 0x00000008L;
        public const long WS_EX_TRANSPARENT = 0x00000020L;
        public const long WS_EX_TOOLWINDOW = 0x00000080L;
        public const long WS_EX_LAYERED = 0x00080000L;
        public const long WS_EX_NOACTIVATE = 0x08000000L;

        public const uint LWA_ALPHA = 0x00000002;
        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_NOZORDER = 0x0004;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_FRAMECHANGED = 0x0020;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint SWP_HIDEWINDOW = 0x0080;

        public const int SW_HIDE = 0;
        public const int SW_SHOW = 5;
        public const int SW_SHOWNOACTIVATE = 4;
        public const int SW_RESTORE = 9;

        public const int WM_ERASEBKGND = 0x0014;
        public const int WM_MOUSEACTIVATE = 0x0021;
        public const int WM_DPICHANGED = 0x02E0;
        public const int MA_NOACTIVATE = 3;

        public const int VK_LBUTTON = 0x01;
        public const uint MONITOR_DEFAULTTONEAREST = 2;
        public const uint GW_OWNER = 4;
        public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;

        public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern IntPtr LoadLibrary(string lpFileName);

        [DllImport("kernel32.dll", CharSet = CharSet.Ansi, SetLastError = true)]
        public static extern IntPtr GetProcAddress(IntPtr hModule, string procName);

        [DllImport("dwmapi.dll")]
        public static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref MARGINS pMarInset);

        [DllImport("dwmapi.dll")]
        public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        [DllImport("user32.dll")]
        public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
        public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
        public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

        [DllImport("user32.dll")]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        public static extern bool GetCursorPos(out POINT lpPoint);

        [DllImport("user32.dll")]
        public static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll")]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        [DllImport("shcore.dll")]
        public static extern int SetProcessDpiAwareness(int awareness);

        [DllImport("user32.dll")]
        public static extern uint GetDpiForWindow(IntPtr hwnd);

        [DllImport("winmm.dll")]
        public static extern uint timeBeginPeriod(uint uPeriod);

        [DllImport("winmm.dll")]
        public static extern uint timeEndPeriod(uint uPeriod);

        public static void EnablePerMonitorDpi()
        {
            try
            {
                // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
                if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
            }
            catch { }
            try
            {
                if (SetProcessDpiAwareness(2) == 0) return;
            }
            catch { }
            try { SetProcessDPIAware(); } catch { }
        }

        public static double GetDpiScale(IntPtr hwnd)
        {
            try
            {
                if (hwnd != IntPtr.Zero)
                {
                    uint dpi = GetDpiForWindow(hwnd);
                    if (dpi >= 72 && dpi <= 480) return dpi / 96.0;
                }
            }
            catch { }
            return 1.0;
        }

        public static RECT GetWorkAreaForPoint(POINT pt)
        {
            IntPtr mon = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
            return GetWorkAreaForMonitor(mon);
        }

        public static RECT GetWorkAreaForWindow(IntPtr hwnd)
        {
            IntPtr mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            return GetWorkAreaForMonitor(mon);
        }

        private static RECT GetWorkAreaForMonitor(IntPtr mon)
        {
            var mi = new MONITORINFO();
            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
            if (mon != IntPtr.Zero && GetMonitorInfo(mon, ref mi))
            {
                return mi.rcWork;
            }
            var wa = Screen.PrimaryScreen.WorkingArea;
            return new RECT { Left = wa.Left, Top = wa.Top, Right = wa.Right, Bottom = wa.Bottom };
        }
    }

    #endregion

    #region Helper Callback Wrappers

    sealed class ActionEnvHandler : ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler
    {
        private readonly Action<int, ICoreWebView2Environment> _cb;
        public ActionEnvHandler(Action<int, ICoreWebView2Environment> cb) { _cb = cb; }
        public int Invoke(int errorCode, ICoreWebView2Environment result)
        {
            if (_cb != null) _cb(errorCode, result);
            return 0;
        }
    }

    sealed class ActionCtrlHandler : ICoreWebView2CreateCoreWebView2ControllerCompletedHandler
    {
        private readonly Action<int, ICoreWebView2Controller> _cb;
        public ActionCtrlHandler(Action<int, ICoreWebView2Controller> cb) { _cb = cb; }
        public int Invoke(int errorCode, ICoreWebView2Controller result)
        {
            if (_cb != null) _cb(errorCode, result);
            return 0;
        }
    }

    sealed class ActionMsgHandler : ICoreWebView2WebMessageReceivedEventHandler
    {
        private readonly Action<string> _cb;
        public ActionMsgHandler(Action<string> cb) { _cb = cb; }
        public int Invoke(ICoreWebView2 sender, ICoreWebView2WebMessageReceivedEventArgs args)
        {
            try
            {
                string json;
                if (args != null && args.get_WebMessageAsJson(out json) == 0 && !string.IsNullOrEmpty(json))
                {
                    if (_cb != null) _cb(json);
                }
            }
            catch { }
            return 0;
        }
    }

    sealed class ActionExecHandler : ICoreWebView2ExecuteScriptCompletedHandler
    {
        private readonly Action<int, string> _cb;
        public ActionExecHandler(Action<int, string> cb) { _cb = cb; }
        public int Invoke(int errorCode, string result)
        {
            if (_cb != null) _cb(errorCode, result);
            return 0;
        }
    }

    #endregion

    #region Transparent Borderless Form

    sealed class FloatingHostForm : Form
    {
        private readonly bool _noActivate;
        public ICoreWebView2Controller Controller;
        public Action OnDpiScaleChanged;

        public FloatingHostForm(bool noActivate)
        {
            _noActivate = noActivate;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint, true);
        }

        protected override bool ShowWithoutActivation
        {
            get { return _noActivate; }
        }

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= (int)(Native.WS_EX_TOOLWINDOW | Native.WS_EX_TOPMOST | Native.WS_EX_LAYERED);
                if (_noActivate) cp.ExStyle |= (int)Native.WS_EX_NOACTIVATE;
                return cp;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyGlassTransparency();
        }

        public void ApplyGlassTransparency()
        {
            if (!IsHandleCreated) return;
            try { Native.SetLayeredWindowAttributes(Handle, 0, 255, Native.LWA_ALPHA); } catch { }
            try
            {
                var m = new MARGINS { Left = -1, Right = -1, Top = -1, Bottom = -1 };
                Native.DwmExtendFrameIntoClientArea(Handle, ref m);
            }
            catch { }
        }

        protected override void OnPaintBackground(PaintEventArgs e) { }

        protected override void OnPaint(PaintEventArgs e)
        {
            try { e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0)); } catch { }
        }

        public void SyncWebViewBounds()
        {
            if (Controller == null || !IsHandleCreated) return;
            try
            {
                var r = new RECT { Left = 0, Top = 0, Right = ClientSize.Width, Bottom = ClientSize.Height };
                Controller.put_Bounds(r);
                Controller.NotifyParentWindowPositionChanged();
            }
            catch { }
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            SyncWebViewBounds();
        }

        protected override void OnLocationChanged(EventArgs e)
        {
            base.OnLocationChanged(e);
            if (Controller != null)
            {
                try { Controller.NotifyParentWindowPositionChanged(); } catch { }
            }
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == Native.WM_ERASEBKGND)
            {
                m.Result = new IntPtr(1);
                return;
            }
            if (_noActivate && m.Msg == Native.WM_MOUSEACTIVATE)
            {
                m.Result = new IntPtr(Native.MA_NOACTIVATE);
                return;
            }
            if (m.Msg == Native.WM_DPICHANGED)
            {
                base.WndProc(ref m);
                if (OnDpiScaleChanged != null) OnDpiScaleChanged();
                return;
            }
            base.WndProc(ref m);
        }
    }

    #endregion

    #region Main Floating Pet Host Controller

    // Pure physical-pixel limits; only the visible sprite, not its transparent stage, is constrained.
    struct MovementLimits { public int MinX, MaxX, MinY, MaxY; }
    static class PetGeometry
    {
        public static RECT Visual(int size, int width, int height, double scale, bool orb)
        {
            if (orb) return new RECT { Left = 0, Top = 0, Right = width, Bottom = height };
            double canvasW = Math.Round(size * 1.5), canvasLeft = (width / scale - canvasW) / 2.0;
            return new RECT {
                Left = (int)Math.Round((canvasLeft + canvasW * 245.0 / 720) * scale),
                Top = (int)Math.Round((50 + size * 108.0 / 480) * scale),
                Right = (int)Math.Round((canvasLeft + canvasW * 474.0 / 720) * scale),
                Bottom = (int)Math.Round((50 + size * 459.0 / 480) * scale)
            };
        }
        public static string DockSide(RECT work, RECT visible, double velocity, double scale, bool enabled)
        {
            if (!enabled || double.IsNaN(velocity) || double.IsInfinity(velocity) || Math.Abs(velocity) / 18.0 >= 0.35) return "none";
            double left = Math.Abs(visible.Left - work.Left), right = Math.Abs(visible.Right - work.Right);
            if (Math.Min(left, right) > 24 * scale) return "none";
            return left <= right ? "left" : "right";
        }
        public static bool HasDragMotion(POINT from, POINT to, double scale)
        {
            double dx = (double)to.X - from.X, dy = (double)to.Y - from.Y;
            return dx * dx + dy * dy >= 25 * scale * scale;
        }

        public static int DockTarget(RECT work, int size, int width, double scale, string side)
        {
            bool left = side == "left";
            double canvasWidth = Math.Floor(size * 1.5 + 0.5);
            double anchor = (width / scale - canvasWidth) / 2 + canvasWidth * (left ? 264.0 : 456.0) / 720;
            return (left ? work.Left : work.Right) - (int)Math.Floor(anchor * scale + 0.5);
        }

        public static bool NearBoundary(int x, int y, MovementLimits limits, double scale)
        {
            return x <= limits.MinX + 24 * scale || x >= limits.MaxX - 24 * scale ||
                y <= limits.MinY + 8 * scale || y >= limits.MaxY - 8 * scale;
        }
        public static MovementLimits Limits(RECT work, int size, int width, int height, double scale, bool orb)
        {
            RECT v = Visual(size, width, height, scale, orb);
            int minX = work.Left - v.Left, minY = work.Top - v.Top;
            return new MovementLimits { MinX = minX, MaxX = Math.Max(minX, work.Right - v.Right),
                MinY = minY, MaxY = Math.Max(minY, work.Bottom - v.Bottom) };
        }
    }

    sealed class HakimiPetApp : ApplicationContext
    {
        private const double ASPECT = 1.5;
        private const int EXTRA_H = 104;
        private const int MIN_STAGE_W = 432;
        private const int PANEL_W = 400;
        private const int PANEL_H = 384;
        private const int ORB_SIZE = 52;

        [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Unicode)]
        private delegate int CreateEnvInternalDel(
            [MarshalAs(UnmanagedType.I1)] bool checkRunning,
            int runtimeType,
            [MarshalAs(UnmanagedType.LPWStr)] string userDataFolder,
            IntPtr envOptions,
            ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler handler);

        [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Unicode)]
        private delegate int CreateEnvLoaderDel(
            [MarshalAs(UnmanagedType.LPWStr)] string browserExecutableFolder,
            [MarshalAs(UnmanagedType.LPWStr)] string userDataFolder,
            IntPtr envOptions,
            ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler handler);

        private readonly int _port;
        private readonly string _baseDir;
        private readonly string _logPath;
        private readonly int _companionPid;
        private readonly uint _myPid;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = 4 * 1024 * 1024 };

        private readonly FloatingHostForm _petWin;
        private readonly FloatingHostForm _panelWin;
        private ICoreWebView2Environment _env;
        private ICoreWebView2Controller _petCtrl;
        private ICoreWebView2 _petWv;
        private ICoreWebView2Controller _panelCtrl;
        private ICoreWebView2 _panelWv;

        // Keep delegates / COM handlers rooted for lifetime of app
        private ActionEnvHandler _envHandler;
        private ActionCtrlHandler _petCtrlHandler;
        private ActionCtrlHandler _panelCtrlHandler;
        private ActionMsgHandler _petMsgHandler;
        private ActionMsgHandler _panelMsgHandler;
        private ActionExecHandler _noopExecHandler;

        private readonly System.Windows.Forms.Timer _fastTimer;
        private readonly System.Windows.Forms.Timer _bindTimer;

        // Logical & host state (mirrors macOS floating-pet.js)
        private int _savedSizeH = 240;
        private string _petName = "小星";
        private bool _isPetVisible = true;
        private bool _boundToAgy = false;
        private bool _isOrbMode = false;
        private bool _isPanelOpen = false;
        private bool _isShowingOnScreen = false;
        private int _savedFullX;
        private int _savedFullY;
        private bool _lastAgyRunning = false;
        private bool _hasLastAgyRect = false;
        private RECT _lastAgyRect;
        private bool _dockedOnce = false;
        private bool _hasStrollSub = false;
        private double _strollSubX;
        private double _strollSubY;

        // Drag, stroll, wand, click-through state
        private bool _nativeDragging = false;
        private bool _dragPressed = false;
        private int _dragPressId;
        private POINT _dragPressPoint;
        private bool _nearInput = false;
        private bool _nativeStrolling = false;
        private double _nativeStrollVx = 0;
        private double _nativeStrollVy = 0;
        private long _lastStrollTickMs = 0;
        private bool _wandActive = false;
        private long _lastWandTickMs = 0;
        private double _lastWandSentX = -9999;
        private double _lastWandSentY = -9999;
        private bool _lastWandSentInside = false;
        private bool _lastWandSentNear = false;
        private bool _lastIgnoresMouse = false;
        private readonly Dictionary<string, AlphaMask> _hitMasks = new Dictionary<string, AlphaMask>();
        private readonly List<HitBox> _hitBoxes = new List<HitBox>();
        private HitBox _hitBridge;
        private string _hitPose = "rest";
        private bool _hitFlipped;
        private bool _catHover;
        private bool _hitDirty = true;
        private POINT _lastCursor;

        private int _dragMouseStartX = 0;
        private int _dragMouseStartY = 0;
        private int _dragWinStartX = 0;
        private int _dragWinStartY = 0;
        private int _dragLastMX = 0;
        private double _dragVelX = 0;
        private long _dragLastTiltSentAt = 0;
        private int _dragShakeDir = 0;
        private int _dragShakeFlips = 0;
        private long _dragShakeAt = 0;
        private bool _dragDizzySent = false;
        private bool _dragQuiet = false;

        private bool _landCoastActive = false;
        private double _landCoastVx = 0;
        private long _landCoastUntil = 0;

        private bool _edgeDockEnabled = true;
        private string _edgeSide = "none";
        private bool _edgeAnimating = false, _edgeAreaValid = false;
        private RECT _edgeArea;
        private int _edgeFromX, _edgeTargetX;
        private double _edgeStartedAt;
        private string _lastViewport = "";
        private long _lastViewportAt = 0;
        private bool _viewportDirty = true;
        private long _lastHealthCheckMs = 0;
        private int _healthFailCount = 0;
        private bool _healthProbeInFlight = false;

        public HakimiPetApp(int port, string baseDir, int companionPid)
        {
            _port = port;
            _baseDir = baseDir;
            _logPath = Path.Combine(baseDir, "floating-pet.log");
            _companionPid = companionPid;
            _myPid = (uint)Process.GetCurrentProcess().Id;

            HydrateInitialPrefs();

            _petWin = new FloatingHostForm(true);
            _panelWin = new FloatingHostForm(false);
            _petWin.Text = _petName; _panelWin.Text = _petName + " · StarPet";

            // Initial position at bottom-right of primary monitor work area
            var wa = Screen.PrimaryScreen.WorkingArea;
            int logW, logH;
            CalcPetLogicalDims(_savedSizeH, out logW, out logH);
            // Create handles first so GetDpiForWindow works accurately
            var unused1 = _petWin.Handle;
            var unused2 = _panelWin.Handle;
            double scale = Native.GetDpiScale(_petWin.Handle);
            int physW = ScalePx(logW, scale);
            int physH = ScalePx(logH, scale);
            _savedFullX = wa.Right - physW - ScalePx(8, scale);
            _savedFullY = wa.Bottom - physH - ScalePx(32, scale);

            SetPetWindowPhysicalRect(_savedFullX, _savedFullY, physW, physH);
            SetPanelWindowPhysicalRect(_savedFullX, Math.Max(wa.Top + 8, _savedFullY - ScalePx(PANEL_H, scale)), ScalePx(PANEL_W, scale), ScalePx(PANEL_H, scale));

            _petWin.OnDpiScaleChanged = OnPetDpiChanged;
            _petWin.FormClosed += delegate { ExitThread(); };

            _noopExecHandler = new ActionExecHandler(delegate { });
            _petMsgHandler = new ActionMsgHandler(OnWebMessage);
            _panelMsgHandler = new ActionMsgHandler(OnWebMessage);

            _fastTimer = new System.Windows.Forms.Timer { Interval = 60 };
            _fastTimer.Tick += delegate { FastMotionTick(); };

            _bindTimer = new System.Windows.Forms.Timer { Interval = 350 };
            _bindTimer.Tick += delegate { SyncBindingTick(); };

            ShowPetWindowNoActivate();
            HidePanelWindow();

            InitWebView2();
        }

        private void Log(string msg)
        {
            try
            {
                string line = "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] [floating-pet-win] " + msg + "\r\n";
                File.AppendAllText(_logPath, line, Encoding.UTF8);
            }
            catch { }
        }

        private static long NowMs()
        {
            return DateTime.UtcNow.Ticks / TimeSpan.TicksPerMillisecond;
        }

        private static int ScalePx(double logical, double scale)
        {
            return (int)Math.Round(logical * scale);
        }

        private static bool IsLeftButtonDown()
        {
            return (Native.GetAsyncKeyState(Native.VK_LBUTTON) & 0x8000) != 0;
        }

        private void CalcPetLogicalDims(int sizeH, out int w, out int h)
        {
            w = Math.Max(MIN_STAGE_W, (int)Math.Round(sizeH * ASPECT) + 56);
            h = sizeH + EXTRA_H;
        }

        private void GetCurrentPetLogicalDims(out int w, out int h)
        {
            if (_isOrbMode)
            {
                w = ORB_SIZE;
                h = ORB_SIZE;
            }
            else
            {
                CalcPetLogicalDims(_savedSizeH, out w, out h);
            }
        }

        private void HydrateInitialPrefs()
        {
            try
            {
                string prefsPath = Path.Combine(_baseDir, "prefs.json");
                if (!File.Exists(prefsPath)) return;
                string raw = File.ReadAllText(prefsPath, Encoding.UTF8);
                var obj = _json.DeserializeObject(raw) as Dictionary<string, object>;
                if (obj == null) return;
                object v;
                if (obj.TryGetValue("language", out v)) {
                    string lang = Convert.ToString(v, CultureInfo.InvariantCulture);
                    _petName = lang == "en" ? "StarPet" : lang == "ja" ? "スター" : lang == "ko" ? "별이" : "小星";
                }
                if (obj.TryGetValue("petName", out v) && v is string && !string.IsNullOrWhiteSpace((string)v)) _petName = ((string)v).Trim();
                if (obj.TryGetValue("sizePx", out v) && v != null)
                {
                    int sz = Convert.ToInt32(v, CultureInfo.InvariantCulture);
                    _savedSizeH = Math.Max(180, Math.Min(340, sz));
                }
                if (obj.TryGetValue("boundToAgy", out v) && v is bool)
                {
                    _boundToAgy = (bool)v;
                }
                if (obj.TryGetValue("edgeDockEnabled", out v) && v is bool) _edgeDockEnabled = (bool)v;
                if (obj.TryGetValue("petVisible", out v) && v is bool)
                {
                    _isPetVisible = (bool)v;
                }
            }
            catch { }
        }

        private void InitWebView2()
        {
            try
            {
                // Allow WebAudio & WAV effects to play without first-click gesture block
                string prevArgs = Environment.GetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS") ?? "";
                if (prevArgs.IndexOf("autoplay-policy", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    Environment.SetEnvironmentVariable(
                        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                        (prevArgs + " --autoplay-policy=no-user-gesture-required").Trim()
                    );
                }

                string udf = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "AntigravityHakimiPet",
                    "WebView2"
                );
                try { Directory.CreateDirectory(udf); } catch { }

                _envHandler = new ActionEnvHandler(OnEnvironmentCreated);

                // Prefer WebView2Loader.dll if colocated, else directly invoke installed EdgeWebView2 runtime
                string loaderPath = Path.Combine(_baseDir, "WebView2Loader.dll");
                if (File.Exists(loaderPath))
                {
                    IntPtr hLoader = Native.LoadLibrary(loaderPath);
                    if (hLoader != IntPtr.Zero)
                    {
                        IntPtr pFn = Native.GetProcAddress(hLoader, "CreateCoreWebView2EnvironmentWithOptions");
                        if (pFn != IntPtr.Zero)
                        {
                            var fn = (CreateEnvLoaderDel)Marshal.GetDelegateForFunctionPointer(pFn, typeof(CreateEnvLoaderDel));
                            int hrL = fn(null, udf, IntPtr.Zero, _envHandler);
                            if (hrL == 0)
                            {
                                Log("Initializing via WebView2Loader.dll");
                                return;
                            }
                            Log("WebView2Loader.dll returned hr=0x" + hrL.ToString("X"));
                        }
                    }
                }

                int runtimeType;
                string dllPath = FindEmbeddedWebViewDll(out runtimeType);
                if (string.IsNullOrEmpty(dllPath))
                {
                    Log("FATAL: Edge WebView2 Runtime not found on this machine.");
                    Environment.ExitCode = 2;
                    ExitThread();
                    return;
                }

                IntPtr hMod = Native.LoadLibrary(dllPath);
                if (hMod == IntPtr.Zero)
                {
                    Log("FATAL: LoadLibrary failed for " + dllPath + " err=" + Marshal.GetLastWin32Error());
                    Environment.ExitCode = 3;
                    ExitThread();
                    return;
                }

                IntPtr pInternal = Native.GetProcAddress(hMod, "CreateWebViewEnvironmentWithOptionsInternal");
                if (pInternal == IntPtr.Zero)
                {
                    Log("FATAL: CreateWebViewEnvironmentWithOptionsInternal export missing in " + dllPath);
                    Environment.ExitCode = 4;
                    ExitThread();
                    return;
                }

                var createInternal = (CreateEnvInternalDel)Marshal.GetDelegateForFunctionPointer(pInternal, typeof(CreateEnvInternalDel));
                int hr = createInternal(false, runtimeType, udf, IntPtr.Zero, _envHandler);
                if (hr != 0)
                {
                    Log("FATAL: CreateWebViewEnvironmentWithOptionsInternal failed hr=0x" + hr.ToString("X"));
                    Environment.ExitCode = 5;
                    ExitThread();
                    return;
                }
                Log("Initializing WebView2 (runtimeType=" + runtimeType + ") via " + dllPath);
            }
            catch (Exception ex)
            {
                Log("FATAL InitWebView2 exception: " + ex);
                Environment.ExitCode = 6;
                ExitThread();
            }
        }

        private static string FindEmbeddedWebViewDll(out int runtimeType)
        {
            runtimeType = 0;
            // 1. Registry-reported Evergreen WebView2 Runtime version
            string regVer = ReadWebView2RegistryVersion();
            string[] wv2Roots = {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\EdgeWebView\Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\EdgeWebView\Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\EdgeWebView\Application")
            };
            if (!string.IsNullOrEmpty(regVer))
            {
                foreach (var root in wv2Roots)
                {
                    string cand = Path.Combine(root, regVer, @"EBWebView\x64\EmbeddedBrowserWebView.dll");
                    if (File.Exists(cand)) { runtimeType = 0; return cand; }
                }
            }
            // 2. Scan WebView2 Runtime directories by highest version
            string foundWv2 = ScanLatestEmbeddedDll(wv2Roots);
            if (!string.IsNullOrEmpty(foundWv2)) { runtimeType = 0; return foundWv2; }

            // 3. Fallback: Microsoft Edge browser installation
            string[] edgeRoots = {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Edge\Application")
            };
            string foundEdge = ScanLatestEmbeddedDll(edgeRoots);
            if (!string.IsNullOrEmpty(foundEdge)) { runtimeType = 1; return foundEdge; }

            return null;
        }

        private static string ReadWebView2RegistryVersion()
        {
            string[] subKeys = {
                @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
                @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
            };
            RegistryKey[] hives = { Registry.LocalMachine, Registry.CurrentUser };
            foreach (var hive in hives)
            {
                foreach (var sk in subKeys)
                {
                    try
                    {
                        using (var k = hive.OpenSubKey(sk))
                        {
                            if (k != null)
                            {
                                var pv = k.GetValue("pv") as string;
                                if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return pv;
                            }
                        }
                    }
                    catch { }
                }
            }
            return null;
        }

        private static string ScanLatestEmbeddedDll(string[] roots)
        {
            Version bestVer = null;
            string bestPath = null;
            foreach (var root in roots)
            {
                if (!Directory.Exists(root)) continue;
                string[] dirs;
                try { dirs = Directory.GetDirectories(root); } catch { continue; }
                foreach (var dir in dirs)
                {
                    string cand = Path.Combine(dir, @"EBWebView\x64\EmbeddedBrowserWebView.dll");
                    if (!File.Exists(cand)) continue;
                    string name = Path.GetFileName(dir);
                    Version v;
                    if (!Version.TryParse(name, out v)) v = new Version(0, 0, 0, 0);
                    if (bestVer == null || v > bestVer)
                    {
                        bestVer = v;
                        bestPath = cand;
                    }
                }
            }
            return bestPath;
        }

        private void OnEnvironmentCreated(int hr, ICoreWebView2Environment env)
        {
            if (hr != 0 || env == null)
            {
                Log("FATAL: Environment creation failed hr=0x" + hr.ToString("X"));
                Environment.ExitCode = 7;
                ExitThread();
                return;
            }
            _env = env;
            try
            {
                string ver;
                if (env.get_BrowserVersionString(out ver) == 0) Log("WebView2 ready: v" + ver);
            }
            catch { }

            _petCtrlHandler = new ActionCtrlHandler(OnPetControllerCreated);
            _panelCtrlHandler = new ActionCtrlHandler(OnPanelControllerCreated);
            env.CreateCoreWebView2Controller(_petWin.Handle, _petCtrlHandler);
            env.CreateCoreWebView2Controller(_panelWin.Handle, _panelCtrlHandler);
        }

        private void ConfigureController(ICoreWebView2Controller ctrl, FloatingHostForm host, bool initiallyVisible, string url, ActionMsgHandler msgHandler, out ICoreWebView2 wvOut)
        {
            wvOut = null;
            host.Controller = ctrl;
            var ctrl2 = ctrl as ICoreWebView2Controller2;
            if (ctrl2 != null)
            {
                var transparent = new COREWEBVIEW2_COLOR { A = 0, R = 0, G = 0, B = 0 };
                ctrl2.put_DefaultBackgroundColor(transparent);
            }
            host.ApplyGlassTransparency();
            host.SyncWebViewBounds();
            ctrl.put_IsVisible(initiallyVisible);
            ICoreWebView2 wv;
            if (ctrl.get_CoreWebView2(out wv) == 0 && wv != null)
            {
                wvOut = wv;
                try
                {
                    ICoreWebView2Settings settings;
                    if (wv.get_Settings(out settings) == 0 && settings != null)
                    {
                        settings.put_IsScriptEnabled(true);
                        settings.put_IsWebMessageEnabled(true);
                        settings.put_AreDefaultScriptDialogsEnabled(false);
                        settings.put_IsStatusBarEnabled(false);
                        settings.put_AreDefaultContextMenusEnabled(false);
                        settings.put_IsZoomControlEnabled(false);
                        settings.put_IsBuiltInErrorPageEnabled(false);
                    }
                }
                catch { }
                long tok;
                wv.add_WebMessageReceived(msgHandler, out tok);
                wv.Navigate(url);
            }
        }

        private void OnPetControllerCreated(int hr, ICoreWebView2Controller ctrl)
        {
            if (hr != 0 || ctrl == null)
            {
                Log("FATAL: Pet controller failed hr=0x" + hr.ToString("X"));
                Environment.ExitCode = 8;
                ExitThread();
                return;
            }
            _petCtrl = ctrl;
            ConfigureController(ctrl, _petWin, true, "http://127.0.0.1:" + _port + "/pet-window.html", _petMsgHandler, out _petWv);
            _fastTimer.Start();
            _bindTimer.Start();
            SyncBindingTick();
            Log("Pet WebView2 mounted (port=" + _port + ", boundToAgy=" + _boundToAgy + ")");
        }

        private void OnPanelControllerCreated(int hr, ICoreWebView2Controller ctrl)
        {
            if (hr != 0 || ctrl == null)
            {
                Log("WARN: Panel controller failed hr=0x" + hr.ToString("X"));
                return;
            }
            _panelCtrl = ctrl;
            ConfigureController(ctrl, _panelWin, _isPanelOpen, "http://127.0.0.1:" + _port + "/pet-window.html?view=panel", _panelMsgHandler, out _panelWv);
            Log("Panel WebView2 mounted");
        }

        private void EvalPetJs(string code)
        {
            if (_petWv == null) return;
            try { _petWv.ExecuteScript(code, _noopExecHandler); } catch { }
        }

        private void SetWinIgnoresMouse(bool ignore)
        {
            if (ignore == _lastIgnoresMouse) return;
            _lastIgnoresMouse = ignore;
            if (!_petWin.IsHandleCreated) return;
            try
            {
                long ex = Native.GetWindowLongPtr(_petWin.Handle, Native.GWL_EXSTYLE).ToInt64();
                ex |= Native.WS_EX_LAYERED | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TOPMOST | Native.WS_EX_NOACTIVATE;
                if (ignore) ex |= Native.WS_EX_TRANSPARENT;
                else ex &= ~Native.WS_EX_TRANSPARENT;
                Native.SetWindowLongPtr(_petWin.Handle, Native.GWL_EXSTYLE, new IntPtr(ex));
                Native.SetWindowPos(_petWin.Handle, IntPtr.Zero, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE |
                    Native.SWP_NOZORDER | Native.SWP_NOACTIVATE | Native.SWP_FRAMECHANGED);
            }
            catch { }
        }

        private void SetPetWindowPhysicalRect(int x, int y, int w, int h)
        {
            if (!_petWin.IsHandleCreated) return;
            Native.SetWindowPos(_petWin.Handle, Native.HWND_TOPMOST, x, y, w, h, Native.SWP_NOACTIVATE);
            _petWin.SyncWebViewBounds();
            _lastViewport = "";
            _viewportDirty = true;
            _hitDirty = true;
        }

        private void MovePetWindowOrigin(int x, int y)
        {
            if (!_petWin.IsHandleCreated) return;
            Native.SetWindowPos(_petWin.Handle, IntPtr.Zero, x, y, 0, 0, Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
            _viewportDirty = true;
            _hitDirty = true;
            if (_petCtrl != null)
            {
                try { _petCtrl.NotifyParentWindowPositionChanged(); } catch { }
            }
        }

        private void SetPanelWindowPhysicalRect(int x, int y, int w, int h)
        {
            if (!_panelWin.IsHandleCreated) return;
            Native.SetWindowPos(_panelWin.Handle, Native.HWND_TOPMOST, x, y, w, h, Native.SWP_NOACTIVATE);
            _panelWin.SyncWebViewBounds();
        }

        private void ShowPetWindowNoActivate()
        {
            if (!_petWin.IsHandleCreated) return;
            Native.ShowWindow(_petWin.Handle, Native.SW_SHOWNOACTIVATE);
            Native.SetWindowPos(_petWin.Handle, Native.HWND_TOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW);
            if (_petCtrl != null) { try { _petCtrl.put_IsVisible(true); } catch { } }
            _isShowingOnScreen = true;
            _viewportDirty = true;
            _hitDirty = true;
        }

        private void HidePetWindow()
        {
            if (!_petWin.IsHandleCreated) return;
            if (_petCtrl != null) { try { _petCtrl.put_IsVisible(false); } catch { } }
            Native.ShowWindow(_petWin.Handle, Native.SW_HIDE);
            _isShowingOnScreen = false;
            _nearInput = false;
            _dragPressed = false;
            _dragPressId = 0;
            SetHostHover(false);
        }

        private void ShowPanelWindow()
        {
            if (!_panelWin.IsHandleCreated) return;
            PositionPanelNearPet();
            if (_panelCtrl != null) { try { _panelCtrl.put_IsVisible(true); } catch { } }
            Native.ShowWindow(_panelWin.Handle, Native.SW_SHOW);
            Native.SetWindowPos(_panelWin.Handle, Native.HWND_TOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_SHOWWINDOW);
            Native.SetForegroundWindow(_panelWin.Handle);
            if (_panelCtrl != null) { try { _panelCtrl.MoveFocus(0); } catch { } }
        }

        private void HidePanelWindow()
        {
            if (!_panelWin.IsHandleCreated) return;
            if (_panelCtrl != null) { try { _panelCtrl.put_IsVisible(false); } catch { } }
            Native.ShowWindow(_panelWin.Handle, Native.SW_HIDE);
        }

        private void OnPetDpiChanged()
        {
            try
            {
                RECT r;
                if (!Native.GetWindowRect(_petWin.Handle, out r)) return;
                double scale = Native.GetDpiScale(_petWin.Handle);
                int logW, logH;
                GetCurrentPetLogicalDims(out logW, out logH);
                SetPetWindowPhysicalRect(r.Left, r.Top, ScalePx(logW, scale), ScalePx(logH, scale));
                if (_edgeSide != "none") BeginEdgeMotion(); else ClampPetToWorkArea();
                if (_isPanelOpen) PositionPanelNearPet();
            }
            catch { }
        }

        private RECT PetWorkArea(RECT frame, double scale)
        {
            if (_edgeAreaValid && (_edgeSide != "none" || _edgeAnimating)) return _edgeArea;
            RECT v = PetGeometry.Visual(_savedSizeH, frame.Width, frame.Height, scale, _isOrbMode);
            return Native.GetWorkAreaForPoint(new POINT { X = frame.Left + (v.Left + v.Right) / 2,
                Y = frame.Top + (v.Top + v.Bottom) / 2 });
        }

        private static double MotionMs() { return Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency; }

        private void SendEdgeState()
        {
            _hitDirty = true;
            _lastViewport = ""; _lastViewportAt = 0;
            PublishViewport();
            EvalPetJs("window.__petEdgeState && window.__petEdgeState(" + _json.Serialize(new {
                side = _edgeSide, settling = _edgeAnimating,
                clipping = _edgeSide != "none" || _edgeAnimating }) + ");");
        }

        private void BeginEdgeMotion()
        {
            RECT f;
            if (!Native.GetWindowRect(_petWin.Handle, out f) || _isOrbMode) return;
            double scale = Native.GetDpiScale(_petWin.Handle);
            var bounds = PetGeometry.Limits(_edgeArea, _savedSizeH, f.Width, f.Height, scale, false);
            _edgeFromX = f.Left;
            _edgeTargetX = _edgeSide == "none" ? Math.Max(bounds.MinX, Math.Min(bounds.MaxX, f.Left)) :
                PetGeometry.DockTarget(_edgeArea, _savedSizeH, f.Width, scale, _edgeSide);
            _edgeStartedAt = MotionMs();
            _edgeAnimating = f.Left != _edgeTargetX || f.Top < bounds.MinY || f.Top > bounds.MaxY;
            if (!_edgeAnimating && _edgeSide == "none") _edgeAreaValid = false;
            _landCoastActive = false; _landCoastVx = 0;
            SendEdgeState();
        }

        private void SetHostHover(bool hover)
        {
            if (_catHover != hover)
            {
                _catHover = hover;
                EvalPetJs("window.__petSetHover && window.__petSetHover(" + (hover ? "true" : "false") + ");");
            }
        }

        private void UndockEdge(bool animate)
        {
            if (_edgeSide == "none" && !_edgeAnimating) return;
            _edgeSide = "none";
            if (animate && _edgeAreaValid) BeginEdgeMotion();
            else { _edgeAnimating = false; _edgeAreaValid = false; SendEdgeState(); }
        }

        private bool TryDockEdge(double velocity)
        {
            if (_isOrbMode || !_edgeDockEnabled || _wandActive) return false;
            RECT f; POINT mouse;
            if (!Native.GetWindowRect(_petWin.Handle, out f) || !Native.GetCursorPos(out mouse)) return false;
            double scale = Native.GetDpiScale(_petWin.Handle);
            // Select the release monitor by pointer, including an internal monitor seam.
            RECT work = Native.GetWorkAreaForPoint(mouse);
            RECT v = PetGeometry.Visual(_savedSizeH, f.Width, f.Height, scale, false);
            RECT absolute = new RECT { Left = f.Left + v.Left, Right = f.Left + v.Right, Top = f.Top + v.Top, Bottom = f.Top + v.Bottom };
            string side = PetGeometry.DockSide(work, absolute, velocity, scale, _edgeDockEnabled);
            if (side == "none") return false;
            _edgeSide = side; _edgeArea = work; _edgeAreaValid = true;
            _nativeStrolling = false; _nativeStrollVx = 0; _nativeStrollVy = 0;
            BeginEdgeMotion(); return true;
        }

        private void TickEdgeMotion()
        {
            if (!_edgeAnimating || _nativeDragging || _isOrbMode) return;
            RECT f;
            if (!Native.GetWindowRect(_petWin.Handle, out f)) return;
            double t = Math.Max(0, Math.Min(1, (MotionMs() - _edgeStartedAt) / 340.0));
            double ease = 1 - Math.Pow(1 - t, 3);
            double scale = Native.GetDpiScale(_petWin.Handle);
            var bounds = PetGeometry.Limits(_edgeArea, _savedSizeH, f.Width, f.Height, scale, false);
            int x = (int)Math.Round(_edgeFromX + (_edgeTargetX - _edgeFromX) * ease);
            int y = Math.Max(bounds.MinY, Math.Min(bounds.MaxY, f.Top));
            MovePetWindowOrigin(x, y); _savedFullX = x; _savedFullY = y; _hasStrollSub = false;
            if (_isPanelOpen) PositionPanelNearPet();
            if (t >= 1) {
                _edgeAnimating = false;
                if (_edgeSide == "none") _edgeAreaValid = false;
                SendEdgeState();
            }
        }

        private void PublishViewport()
        {
            if (_petWv == null || !_petWin.IsHandleCreated || NowMs() - _lastViewportAt < 60) return;
            _lastViewportAt = NowMs();
            RECT f;
            if (!Native.GetWindowRect(_petWin.Handle, out f)) return;
            double scale = Native.GetDpiScale(_petWin.Handle);
            RECT wa = PetWorkArea(f, scale);
            string value = _json.Serialize(new { left = Math.Max(0, (wa.Left - f.Left) / scale),
                top = Math.Max(0, (wa.Top - f.Top) / scale), right = Math.Min(f.Width / scale, (wa.Right - f.Left) / scale),
                bottom = Math.Min(f.Height / scale, (wa.Bottom - f.Top) / scale) });
            _viewportDirty = false;
            if (value == _lastViewport) return;
            _lastViewport = value;
            EvalPetJs("window.__petSetViewport && window.__petSetViewport(" + value + ");");
        }

        private void ClampPetToWorkArea()
        {
            RECT f;
            if (!Native.GetWindowRect(_petWin.Handle, out f)) return;
            double scale = Native.GetDpiScale(_petWin.Handle);
            var b = PetGeometry.Limits(PetWorkArea(f, scale), _savedSizeH, f.Width, f.Height, scale, _isOrbMode);
            int x = Math.Max(b.MinX, Math.Min(b.MaxX, f.Left)), y = Math.Max(b.MinY, Math.Min(b.MaxY, f.Top));
            MovePetWindowOrigin(x, y);
            if (!_isOrbMode) { _savedFullX = x; _savedFullY = y; }
            _hasStrollSub = false;
        }

        private sealed class AlphaMask
        {
            public readonly int Width;
            public readonly int Height;
            public readonly byte[] Bits;

            public AlphaMask(int width, int height, byte[] bits)
            {
                Width = width; Height = height; Bits = bits;
            }

            public bool Hit(double x, double y)
            {
                int px = Math.Max(0, Math.Min(Width - 1, (int)Math.Floor(x * Width - 0.5)));
                int py = Math.Max(0, Math.Min(Height - 1, (int)Math.Floor(y * Height - 0.5)));
                for (int row = py; row <= Math.Min(py + 1, Height - 1); row++)
                {
                    for (int col = px; col <= Math.Min(px + 1, Width - 1); col++)
                    {
                        int bit = row * Width + col;
                        if ((Bits[bit >> 2] & (1 << (bit & 3))) != 0) return true;
                    }
                }
                return false;
            }
        }

        private sealed class HitBox
        {
            public readonly double Left, Top, Right, Bottom;

            private HitBox(double left, double top, double right, double bottom)
            {
                Left = left; Top = top; Right = right; Bottom = bottom;
            }

            public bool Contains(double x, double y)
            {
                return x >= Left && x < Right && y >= Top && y < Bottom;
            }

            public static HitBox Read(object value)
            {
                var box = value as Dictionary<string, object>;
                double left, top, right, bottom;
                if (box == null || !TryGetDouble(box, "left", out left) || !TryGetDouble(box, "top", out top) ||
                    !TryGetDouble(box, "right", out right) || !TryGetDouble(box, "bottom", out bottom) ||
                    right <= left || bottom <= top) return null;
                return new HitBox(left, top, right, bottom);
            }
        }

        private void CacheMasks(object value)
        {
            var catalog = value as Dictionary<string, object>;
            object masks;
            if (catalog == null || !catalog.TryGetValue("masks", out masks)) return;
            var entries = masks as Dictionary<string, object>;
            int width = (int)GetDouble(catalog, "width", 0), height = (int)GetDouble(catalog, "height", 0);
            if (entries == null || width < 1 || height < 1 || (long)width * height > 16384) return;
            int length = (width * height + 3) / 4;
            _hitMasks.Clear();
            foreach (var entry in entries)
            {
                string hex = entry.Value as string;
                if (hex == null || hex.Length != length) continue;
                var bits = new byte[length];
                bool valid = true;
                for (int i = 0; i < length; i++)
                {
                    char c = char.ToLowerInvariant(hex[i]);
                    if (c >= '0' && c <= '9') bits[i] = (byte)(c - '0');
                    else if (c >= 'a' && c <= 'f') bits[i] = (byte)(c - 'a' + 10);
                    else { valid = false; break; }
                }
                if (valid) _hitMasks[entry.Key] = new AlphaMask(width, height, bits);
            }
            _hitDirty = true;
        }

        private bool HitSprite(string pose, bool flipped, double x, double y, double stageWidth)
        {
            double width = Math.Round(_savedSizeH * ASPECT);
            double nx = (x - (stageWidth - width) / 2.0) / width;
            double ny = (y - 50.0) / _savedSizeH;
            if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return false;
            if (flipped) nx = 1 - nx;
            AlphaMask mask;
            if (_hitMasks.TryGetValue(pose, out mask) || _hitMasks.TryGetValue("rest", out mask))
                return mask.Hit(nx, ny);
            return nx >= 245.0 / 720 && nx <= 474.0 / 720 && ny >= 108.0 / 480 && ny <= 459.0 / 480;
        }

        private void UpdateMouseHit(POINT cursor, RECT frame, double scale)
        {
            // Keep input routed to the pet until a held click or a prospective drag is released.
            if (!_lastIgnoresMouse && IsLeftButtonDown()) { _hitDirty = true; return; }
            bool inWindow = cursor.X >= frame.Left && cursor.X < frame.Right &&
                cursor.Y >= frame.Top && cursor.Y < frame.Bottom;
            if (_edgeAreaValid && (_edgeSide != "none" || _edgeAnimating))
                inWindow = inWindow && cursor.X >= _edgeArea.Left && cursor.X < _edgeArea.Right &&
                    cursor.Y >= _edgeArea.Top && cursor.Y < _edgeArea.Bottom;
            if (!inWindow)
            {
                SetWinIgnoresMouse(true);
                SetHostHover(false);
                return;
            }

            double x = (cursor.X - frame.Left) / scale, y = (cursor.Y - frame.Top) / scale;
            double width = frame.Width / scale;
            bool ui = _hitBoxes.Exists(box => box.Contains(x, y));
            bool hit = _isOrbMode ? ui || (_hitBoxes.Count == 0 && x >= 6 && x < width - 6 && y >= 6 && y < frame.Height / scale - 6)
                : HitSprite(_hitPose, _hitFlipped, x, y, width);
            bool hold = !_isOrbMode && _catHover && _hitBridge != null && _hitBridge.Contains(x, y);
            SetWinIgnoresMouse(!(hit || ui));
            SetHostHover(!_isOrbMode && (hit || ui || hold));
        }

        private bool HasActiveMotion
        {
            get { return _dragPressed || _nativeDragging || _nativeStrolling || _landCoastActive || _edgeAnimating || _wandActive; }
        }

        private void UpdateMotionCadence()
        {
            if (_fastTimer == null) return;
            int interval = _nearInput || HasActiveMotion ? 16 : 60;
            if (_fastTimer.Interval != interval) _fastTimer.Interval = interval;
        }

        private void BeginNativeDrag(POINT pressPoint, int windowX, int windowY)
        {
            _dragPressed = false;
            UndockEdge(false);
            _nativeStrolling = false;
            _nativeStrollVx = 0;
            _nativeStrollVy = 0;
            _nativeDragging = true;
            _landCoastActive = false;
            _landCoastVx = 0;
            _dragVelX = 0;
            SetWinIgnoresMouse(false);
            _dragMouseStartX = pressPoint.X;
            _dragMouseStartY = pressPoint.Y;
            _dragWinStartX = windowX;
            _dragWinStartY = windowY;
            _dragLastMX = pressPoint.X;
            _dragShakeDir = 0;
            _dragShakeFlips = 0;
            _dragShakeAt = NowMs();
            _dragDizzySent = false;
            _dragQuiet = false;
        }

        private void FinishPendingPress()
        {
            if (!_dragPressed) return;
            _dragPressed = false;
            int id = _dragPressId;
            _dragPressId = 0;
            EvalPetJs("window.__petWinTap && window.__petWinTap(" + id + ");");
        }

        private void FinishNativeDrag()
        {
            if (!_nativeDragging) return;
            _nativeDragging = false;
            _dragPressId = 0;
            _hasStrollSub = false;
            double rvx = Math.Max(-18.0, Math.Min(18.0, _dragVelX));
            _dragVelX = 0;
            bool quiet = TryDockEdge(rvx) || _dragQuiet;
            _dragQuiet = false;
            if (!quiet && Math.Abs(rvx) >= 1.4 && !_isOrbMode)
            {
                _landCoastActive = true;
                _landCoastVx = rvx * 0.55;
                _landCoastUntil = NowMs() + 170;
            }
            else
            {
                _landCoastActive = false;
                _landCoastVx = 0;
            }
            EvalPetJs("window.__petDragEnd && window.__petDragEnd(" + rvx.ToString("F1", CultureInfo.InvariantCulture) +
                "," + (quiet ? "true" : "false") + ");");
        }

        private void FastMotionTick()
        {
            try
            {
                POINT m;
                if (!_isShowingOnScreen || !_petWin.IsHandleCreated || !Native.GetCursorPos(out m)) return;
                if (!HasActiveMotion && !_hitDirty && !_viewportDirty && m.X == _lastCursor.X && m.Y == _lastCursor.Y) return;
                _lastCursor = m;
                _hitDirty = false;
                TickEdgeMotion();
                RECT f;
                if (!Native.GetWindowRect(_petWin.Handle, out f)) return;
                double scale = Native.GetDpiScale(_petWin.Handle);
                if (_viewportDirty) PublishViewport();
                int margin = ScalePx(72, scale);
                _nearInput = m.X >= f.Left - margin && m.X < f.Right + margin &&
                    m.Y >= f.Top - margin && m.Y < f.Bottom + margin;

                // The press came from the pet, but its browser may stop producing mousemove
                // as the pointer crosses another app. Track the held button in the host.
                if (_dragPressed)
                {
                    if (!IsLeftButtonDown()) FinishPendingPress();
                    else if (!PetGeometry.HasDragMotion(_dragPressPoint, m, scale)) return;
                    else
                    {
                        BeginNativeDrag(_dragPressPoint, f.Left, f.Top);
                        EvalPetJs("window.__petWinDragStarted && window.__petWinDragStarted(" + _dragPressId + ");");
                    }
                }

                if (!_nativeDragging && !_nativeStrolling && !_landCoastActive && !_edgeAnimating)
                {
                    if (_wandActive)
                    {
                        long nowWandMs = NowMs();
                        if (nowWandMs - _lastWandTickMs < 16) return;
                        _lastWandTickMs = nowWandMs;
                        double wx = (m.X - f.Left) / scale;
                        double wy = (m.Y - f.Top) / scale;
                        double logW = f.Width / scale;
                        double logH = f.Height / scale;
                        bool wIn = wx >= 0 && wx <= logW && wy >= 0 && wy <= logH;
                        bool wNear = wx >= -160 && wx <= logW + 160 && wy >= -90 && wy <= logH + 90;
                        SetWinIgnoresMouse(!wIn);
                        if (wIn != _lastWandSentInside ||
                            wNear != _lastWandSentNear ||
                            (wNear && (Math.Abs(wx - _lastWandSentX) >= 1 || Math.Abs(wy - _lastWandSentY) >= 1)))
                        {
                            _lastWandSentX = wx;
                            _lastWandSentY = wy;
                            _lastWandSentInside = wIn;
                            _lastWandSentNear = wNear;
                            EvalPetJs(
                                "window.__petWandMove && window.__petWandMove(" +
                                wx.ToString("F1", CultureInfo.InvariantCulture) + "," +
                                wy.ToString("F1", CultureInfo.InvariantCulture) + "," +
                                (wIn ? "true" : "false") + "," +
                                (wNear ? "true" : "false") + ");"
                            );
                        }
                        return;
                    }
                }

                if (_nativeDragging)
                {
                    SetWinIgnoresMouse(false);
                    if (!IsLeftButtonDown())
                    {
                        FinishNativeDrag();
                        return;
                    }
                    double dxCss = (m.X - _dragLastMX) / scale;
                    _dragLastMX = m.X;
                    _dragVelX = _dragVelX * 0.55 + dxCss * 0.45;
                    RECT curWa = Native.GetWorkAreaForPoint(m);
                    var limits = PetGeometry.Limits(curWa, _savedSizeH, f.Width, f.Height, scale, _isOrbMode);
                    int minX = limits.MinX, maxX = limits.MaxX, minY = limits.MinY, maxY = limits.MaxY;
                    int rawNx = _dragWinStartX + (m.X - _dragMouseStartX);
                    int rawNy = _dragWinStartY + (m.Y - _dragMouseStartY);
                    int nx = Math.Max(minX, Math.Min(maxX, rawNx));
                    int ny = Math.Max(minY, Math.Min(maxY, rawNy));
                    if (nx != f.Left || ny != f.Top)
                    {
                        MovePetWindowOrigin(nx, ny);
                        if (!_isOrbMode) { _savedFullX = nx; _savedFullY = ny; }
                        _strollSubX = nx; _strollSubY = ny; _hasStrollSub = true;
                        if (_isPanelOpen) PositionPanelNearPet();
                    }
                    bool quiet = PetGeometry.NearBoundary(nx, ny, limits, scale);
                    if (quiet != _dragQuiet)
                    {
                        _dragQuiet = quiet;
                        _dragShakeDir = 0;
                        _dragShakeFlips = 0;
                        EvalPetJs("window.__petSetDragQuiet && window.__petSetDragQuiet(" + (quiet ? "true" : "false") + ");");
                    }
                    if (quiet) return;
                    long nowMs = NowMs();
                    if (Math.Abs(dxCss) >= 1.0 && nowMs - _dragLastTiltSentAt > 28)
                    {
                        _dragLastTiltSentAt = nowMs;
                        EvalPetJs("window.__petDragTilt && window.__petDragTilt(" + dxCss.ToString("F1", CultureInfo.InvariantCulture) + ");");
                    }
                    if (Math.Abs(dxCss) >= 5.0)
                    {
                        int curDir = dxCss > 0 ? 1 : -1;
                        if (nowMs - _dragShakeAt > 1500)
                        {
                            _dragShakeFlips = 0;
                            _dragShakeAt = nowMs;
                        }
                        if (_dragShakeDir != 0 && curDir != _dragShakeDir)
                        {
                            _dragShakeFlips += 1;
                            if (_dragShakeFlips >= 5 && !_dragDizzySent)
                            {
                                _dragDizzySent = true;
                                EvalPetJs("window.__petOnShakeDizzy && window.__petOnShakeDizzy();");
                            }
                        }
                        _dragShakeDir = curDir;
                    }
                    return;
                }

                if (_landCoastActive && !_nativeDragging && !_isOrbMode)
                {
                    long nowCoast = NowMs();
                    if (nowCoast >= _landCoastUntil || Math.Abs(_landCoastVx) < 0.25)
                    {
                        _landCoastActive = false;
                        _landCoastVx = 0;
                    }
                    else
                    {
                        RECT coastWa = PetWorkArea(f, scale);
                        var coastLimits = PetGeometry.Limits(coastWa, _savedSizeH, f.Width, f.Height, scale, false);
                        int minCX = coastLimits.MinX, maxCX = coastLimits.MaxX;
                        int cnx = Math.Max(minCX, Math.Min(maxCX, (int)Math.Round(f.Left + _landCoastVx * scale)));
                        _landCoastVx *= 0.84;
                        if (cnx != f.Left)
                        {
                            MovePetWindowOrigin(cnx, f.Top);
                            _savedFullX = cnx; _savedFullY = f.Top;
                            _strollSubX = cnx; _strollSubY = f.Top; _hasStrollSub = true;
                            if (_isPanelOpen) PositionPanelNearPet();
                        }
                    }
                }

                // Frame-rate-independent stroll, stopped at the visible work-area bounds.
                if (_nativeStrolling && !_isOrbMode && !_edgeAnimating && _edgeSide == "none")
                {
                    long nowStroll = NowMs();
                    double dtSec = _lastStrollTickMs > 0
                        ? Math.Min(0.05, Math.Max(0.0, (nowStroll - _lastStrollTickMs) / 1000.0))
                        : 0.008;
                    _lastStrollTickMs = nowStroll;
                    if (dtSec > 0)
                    {
                        RECT curWaS = PetWorkArea(f, scale);
                        bool useAgy = _boundToAgy && _lastAgyRunning && _hasLastAgyRect &&
                            f.Right > _lastAgyRect.Left && f.Left < _lastAgyRect.Right &&
                            f.Bottom > _lastAgyRect.Top && f.Top < _lastAgyRect.Bottom;
                        if (useAgy) curWaS = new RECT { Left = Math.Max(curWaS.Left, _lastAgyRect.Left),
                            Top = Math.Max(curWaS.Top, _lastAgyRect.Top), Right = Math.Min(curWaS.Right, _lastAgyRect.Right),
                            Bottom = Math.Min(curWaS.Bottom, _lastAgyRect.Bottom) };
                        var strollLimits = PetGeometry.Limits(curWaS, _savedSizeH, f.Width, f.Height, scale, false);
                        int minXS = strollLimits.MinX, maxXS = strollLimits.MaxX;
                        int minYS = strollLimits.MinY, maxYS = strollLimits.MaxY;

                        if (!_hasStrollSub || Math.Abs(_strollSubX - f.Left) > 3) _strollSubX = f.Left;
                        if (!_hasStrollSub || Math.Abs(_strollSubY - f.Top) > 3) _strollSubY = f.Top;
                        _hasStrollSub = true;

                        double sdx = _nativeStrollVx * scale * dtSec;
                        double sdy = _nativeStrollVy * scale * dtSec; // pet-window vy is already screen top-down
                        double rawX = _strollSubX + sdx;
                        double rawY = _strollSubY + sdy;
                        string hitH = "";
                        string hitV = "";
                        if (sdx < 0 && rawX <= minXS) { rawX = minXS; hitH = "left"; }
                        else if (sdx > 0 && rawX >= maxXS) { rawX = maxXS; hitH = "right"; }
                        if (sdy < 0 && rawY <= minYS) { rawY = minYS; hitV = "top"; }
                        else if (sdy > 0 && rawY >= maxYS) { rawY = maxYS; hitV = "bottom"; }

                        _strollSubX = rawX;
                        _strollSubY = rawY;
                        int snx = (int)Math.Round(rawX);
                        int sny = (int)Math.Round(rawY);
                        if (snx != f.Left || sny != f.Top)
                        {
                            MovePetWindowOrigin(snx, sny);
                            _savedFullX = snx; _savedFullY = sny;
                            if (_isPanelOpen) PositionPanelNearPet();
                        }
                        string hitSide = (hitH.Length > 0 && hitV.Length > 0) ? (hitH + "-" + hitV) : (hitH.Length > 0 ? hitH : hitV);
                        if (hitSide.Length > 0)
                        {
                            _nativeStrolling = false;
                            _nativeStrollVx = 0;
                            _nativeStrollVy = 0;
                            EvalPetJs("window.__petOnBoundary && window.__petOnBoundary('" + hitSide + "');");
                        }
                    }
                }

                if (_hitDirty) Native.GetWindowRect(_petWin.Handle, out f);
                UpdateMouseHit(m, f, Native.GetDpiScale(_petWin.Handle));
            }
            catch { }
            finally { UpdateMotionCadence(); }
        }

        private bool FindAntigravityMainWindow(out IntPtr bestHwnd, out RECT bestRect, out HashSet<uint> agyPids)
        {
            bestHwnd = IntPtr.Zero;
            bestRect = new RECT();
            agyPids = new HashSet<uint>();
            try
            {
                var procs = Process.GetProcessesByName("Antigravity");
                foreach (var p in procs)
                {
                    try { agyPids.Add((uint)p.Id); } catch { }
                    finally { try { p.Dispose(); } catch { } }
                }
            }
            catch { }
            if (agyPids.Count == 0) return false;

            IntPtr foundHwnd = IntPtr.Zero;
            RECT foundRect = new RECT();
            long bestArea = 0;
            HashSet<uint> pidsLocal = agyPids;

            Native.EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                try
                {
                    if (!Native.IsWindowVisible(hWnd) || Native.IsIconic(hWnd)) return true;
                    if (Native.GetWindow(hWnd, Native.GW_OWNER) != IntPtr.Zero) return true;
                    uint pid;
                    Native.GetWindowThreadProcessId(hWnd, out pid);
                    if (!pidsLocal.Contains(pid)) return true;
                    RECT r;
                    if (Native.DwmGetWindowAttribute(hWnd, Native.DWMWA_EXTENDED_FRAME_BOUNDS, out r, Marshal.SizeOf(typeof(RECT))) != 0)
                    {
                        if (!Native.GetWindowRect(hWnd, out r)) return true;
                    }
                    if (r.Width < 360 || r.Height < 260) return true;
                    long area = (long)r.Width * r.Height;
                    if (area > bestArea)
                    {
                        bestArea = area;
                        foundHwnd = hWnd;
                        foundRect = r;
                    }
                }
                catch { }
                return true;
            }, IntPtr.Zero);

            bestHwnd = foundHwnd;
            bestRect = foundRect;
            return foundHwnd != IntPtr.Zero;
        }

        private void PositionPanelNearPet()
        {
            if (!_petWin.IsHandleCreated || !_panelWin.IsHandleCreated) return;
            RECT cur;
            if (!Native.GetWindowRect(_petWin.Handle, out cur)) return;
            double scale = Native.GetDpiScale(_petWin.Handle);
            int pW = ScalePx(PANEL_W, scale);
            int pH = ScalePx(PANEL_H, scale);
            int pad8 = ScalePx(8, scale);
            int overlap6 = ScalePx(6, scale);
            RECT wa = PetWorkArea(cur, scale);

            int px = (int)Math.Round(cur.Left + (cur.Width - pW) / 2.0);
            int py = cur.Top - pH + overlap6; // Above pet

            if (px + pW > wa.Right - pad8) px = wa.Right - pW - pad8;
            if (px < wa.Left + pad8) px = wa.Left + pad8;

            // Flip below pet if not enough room above (pet itself never jumps)
            if (py < wa.Top + pad8)
            {
                int belowY = cur.Bottom - overlap6;
                if (belowY + pH <= wa.Bottom - pad8) py = belowY;
                else py = wa.Top + pad8;
            }
            SetPanelWindowPhysicalRect(px, py, pW, pH);
        }

        private void SetPanelOpenState(bool open)
        {
            bool next = _isOrbMode ? false : open;
            _isPanelOpen = next;
            PostCompanion("/api/panel-state", "{\"open\":" + (next ? "true" : "false") + "}");
            if (_isPanelOpen) ShowPanelWindow();
            else HidePanelWindow();
        }

        private void DockToAntigravity()
        {
            IntPtr agyHwnd = IntPtr.Zero;
            RECT agyRect = new RECT();
            HashSet<uint> agyPids = null;
            bool hasAgy = _boundToAgy && FindAntigravityMainWindow(out agyHwnd, out agyRect, out agyPids);
            double scale = Native.GetDpiScale(_petWin.Handle);
            int logW, logH;
            GetCurrentPetLogicalDims(out logW, out logH);
            int physW = ScalePx(logW, scale);
            int physH = ScalePx(logH, scale);
            int tx, ty;
            if (_boundToAgy && hasAgy)
            {
                tx = agyRect.Right - physW - ScalePx(6, scale);
                ty = agyRect.Bottom - physH - ScalePx(30, scale);
                _lastAgyRect = agyRect;
                _hasLastAgyRect = true;
            }
            else
            {
                RECT current;
                Native.GetWindowRect(_petWin.Handle, out current);
                RECT wa = PetWorkArea(current, scale);
                var limits = PetGeometry.Limits(wa, _savedSizeH, physW, physH, scale, _isOrbMode);
                tx = limits.MaxX - ScalePx(24, scale);
                ty = limits.MaxY - ScalePx(2, scale);
            }
            if (!_isOrbMode) { _savedFullX = tx; _savedFullY = ty; }
            SetPetWindowPhysicalRect(tx, ty, physW, physH);
            if (_isPanelOpen) PositionPanelNearPet();
        }

        private void EnterOrbMode()
        {
            _nativeStrolling = false;
            _nativeStrollVx = 0;
            _nativeStrollVy = 0;
            if (_isPanelOpen) SetPanelOpenState(false);
            if (!_isOrbMode)
            {
                RECT cur;
                if (Native.GetWindowRect(_petWin.Handle, out cur))
                {
                    _savedFullX = cur.Left;
                    _savedFullY = cur.Top;
                    double scale = Native.GetDpiScale(_petWin.Handle);
                    int orbPhys = ScalePx(ORB_SIZE, scale);
                    int ox = _savedFullX + cur.Width - orbPhys - ScalePx(8, scale);
                    int oy = _savedFullY + cur.Height - orbPhys - ScalePx(8, scale);
                    _isOrbMode = true;
                    SetPetWindowPhysicalRect(ox, oy, orbPhys, orbPhys);
                }
                else
                {
                    _isOrbMode = true;
                }
            }
            SetWinIgnoresMouse(false);
            ShowPetWindowNoActivate();
        }

        private void ExitOrbMode()
        {
            if (!_isOrbMode) return;
            _isOrbMode = false;
            double scale = Native.GetDpiScale(_petWin.Handle);
            int logW, logH;
            CalcPetLogicalDims(_savedSizeH, out logW, out logH);
            SetPetWindowPhysicalRect(_savedFullX, _savedFullY, ScalePx(logW, scale), ScalePx(logH, scale));
        }

        private void PostCompanion(string pathname, string jsonBody)
        {
            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + _port + pathname);
                    req.Method = "POST";
                    req.ContentType = "application/json";
                    req.Timeout = 2500;
                    byte[] data = Encoding.UTF8.GetBytes(jsonBody ?? "{}");
                    req.ContentLength = data.Length;
                    using (var s = req.GetRequestStream()) s.Write(data, 0, data.Length);
                    using (var resp = req.GetResponse()) { }
                }
                catch { }
            });
        }

        private void TriggerEntrance(string reason)
        {
            string safe = (reason ?? "launch").Replace("\"", "");
            PostCompanion("/api/pet-entrance", "{\"reason\":\"" + safe + "\"}");
        }

        private void ApplyVisibility(bool visible, bool useOrb, bool playEntrance)
        {
            _isPetVisible = visible;
            if (_isPetVisible)
            {
                ExitOrbMode();
                ShowPetWindowNoActivate();
                if (playEntrance) TriggerEntrance("summon");
            }
            else if (useOrb)
            {
                EnterOrbMode();
            }
            else
            {
                _nativeDragging = false;
                _nativeStrolling = false;
                _nativeStrollVx = 0;
                _nativeStrollVy = 0;
                if (_isPanelOpen) SetPanelOpenState(false);
                ExitOrbMode();
                HidePetWindow();
            }
        }

        private void CheckCompanionLiveness()
        {
            if (_companionPid <= 0) return;
            long now = NowMs();
            if (now - _lastHealthCheckMs < 3500 || _healthProbeInFlight) return;
            _lastHealthCheckMs = now;
            bool parentAlive = false;
            try
            {
                using (var p = Process.GetProcessById(_companionPid))
                {
                    parentAlive = !p.HasExited;
                }
            }
            catch { parentAlive = false; }
            if (parentAlive)
            {
                _healthFailCount = 0;
                return;
            }
            // Parent PID exited: verify if another companion instance is serving /health before quitting
            _healthProbeInFlight = true;
            ThreadPool.QueueUserWorkItem(delegate
            {
                bool ok = false;
                try
                {
                    var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + _port + "/health");
                    req.Timeout = 1500;
                    using (var resp = (HttpWebResponse)req.GetResponse())
                    {
                        ok = ((int)resp.StatusCode == 200);
                    }
                }
                catch { ok = false; }
                _healthProbeInFlight = false;
                if (ok) { _healthFailCount = 0; return; }
                _healthFailCount++;
                if (_healthFailCount >= 3)
                {
                    Log("Companion unreachable after parent exit; shutting down cleanly.");
                    try { _petWin.BeginInvoke((Action)delegate { ExitThread(); }); } catch { }
                }
            });
        }

        private void SyncBindingTick()
        {
            try
            {
                CheckCompanionLiveness();
                if (_nativeDragging || _dragPressed) return;

                if (!_boundToAgy)
                {
                    _dockedOnce = true;
                    if (_isPetVisible || _isOrbMode)
                    {
                        if (!_isShowingOnScreen)
                        {
                            ShowPetWindowNoActivate();
                            if (_isPanelOpen) ShowPanelWindow();
                        }
                        else
                        {
                            // Keep pet topmost above other Windows apps without stealing focus
                            Native.SetWindowPos(_petWin.Handle, Native.HWND_TOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
                        }
                    }
                    return;
                }

                IntPtr agyHwnd;
                RECT agyRect;
                HashSet<uint> agyPids;
                bool hasAgyRect = FindAntigravityMainWindow(out agyHwnd, out agyRect, out agyPids);
                bool agyRunning = agyPids.Count > 0;

                if (agyRunning && hasAgyRect && !_dockedOnce && _edgeSide == "none")
                {
                    _dockedOnce = true;
                    DockToAntigravity();
                }

                IntPtr fgHwnd = Native.GetForegroundWindow();
                uint fgPid = 0;
                if (fgHwnd != IntPtr.Zero) Native.GetWindowThreadProcessId(fgHwnd, out fgPid);
                bool shouldBeVisible = agyRunning && hasAgyRect && (agyPids.Contains(fgPid) || fgPid == _myPid);

                if (!shouldBeVisible)
                {
                    if (_isShowingOnScreen)
                    {
                        HidePetWindow();
                        HidePanelWindow();
                    }
                    _lastAgyRunning = agyRunning;
                    return;
                }

                if (_hasLastAgyRect && hasAgyRect && _edgeSide == "none" && !_edgeAnimating)
                {
                    int dRight = agyRect.Right - _lastAgyRect.Right;
                    int dBottom = agyRect.Bottom - _lastAgyRect.Bottom;
                    if (Math.Abs(dRight) >= 1 || Math.Abs(dBottom) >= 1)
                    {
                        RECT cur;
                        if (Native.GetWindowRect(_petWin.Handle, out cur))
                        {
                            int nx = cur.Left + dRight;
                            int ny = cur.Top + dBottom;
                            MovePetWindowOrigin(nx, ny);
                            _savedFullX += dRight;
                            _savedFullY += dBottom;
                            if (_hasStrollSub) { _strollSubX += dRight; _strollSubY += dBottom; }
                            if (_isPanelOpen) PositionPanelNearPet();
                        }
                        _lastAgyRect = agyRect;
                    }
                }
                else if (hasAgyRect)
                {
                    _lastAgyRect = agyRect;
                    _hasLastAgyRect = true;
                }

                if (_isPetVisible || _isOrbMode)
                {
                    bool freshlyOpened = !_lastAgyRunning && agyRunning;
                    if (!_isShowingOnScreen)
                    {
                        ShowPetWindowNoActivate();
                        if (_isPanelOpen) ShowPanelWindow();
                        if (freshlyOpened && _isPetVisible) TriggerEntrance("launch");
                    }
                }
                _lastAgyRunning = agyRunning;
            }
            catch { }
        }

        private static double GetDouble(Dictionary<string, object> d, string key, double defVal)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null)
            {
                try
                {
                    double x = Convert.ToDouble(v, CultureInfo.InvariantCulture);
                    if (!double.IsNaN(x) && !double.IsInfinity(x)) return x;
                }
                catch { }
            }
            return defVal;
        }

        private static bool TryGetDouble(Dictionary<string, object> d, string key, out double val)
        {
            val = 0;
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null)
            {
                try
                {
                    double x = Convert.ToDouble(v, CultureInfo.InvariantCulture);
                    if (!double.IsNaN(x) && !double.IsInfinity(x)) { val = x; return true; }
                }
                catch { }
            }
            return false;
        }

        private static bool GetBool(Dictionary<string, object> d, string key, bool defVal)
        {
            object v;
            if (d != null && d.TryGetValue(key, out v) && v != null)
            {
                if (v is bool) return (bool)v;
                try { return Convert.ToBoolean(v, CultureInfo.InvariantCulture); } catch { }
            }
            return defVal;
        }

        private static string GetString(Dictionary<string, object> d, string key)
        {
            object v;
            return (d != null && d.TryGetValue(key, out v) && v != null) ? Convert.ToString(v, CultureInfo.InvariantCulture) : "";
        }

        private void OnWebMessage(string jsonStr)
        {
            try
            {
                var body = _json.DeserializeObject(jsonStr) as Dictionary<string, object>;
                if (body == null) return;
                string type = GetString(body, "type");
                if (string.IsNullOrEmpty(type)) return;

                double scale = Native.GetDpiScale(_petWin.Handle);

                if (type == "dragPress")
                {
                    if (_isOrbMode || _nativeDragging) return;
                    RECT frame;
                    double x, y;
                    if (!Native.GetWindowRect(_petWin.Handle, out frame) ||
                        !TryGetDouble(body, "grabX", out x) || !TryGetDouble(body, "grabTop", out y)) return;
                    _dragPressId = (int)GetDouble(body, "pressId", 0);
                    _dragPressPoint = new POINT { X = frame.Left + ScalePx(x, scale), Y = frame.Top + ScalePx(y, scale) };
                    _dragPressed = true;
                    _landCoastActive = false;
                    _hitDirty = true;
                    SetWinIgnoresMouse(false);
                }
                else if (type == "dragStart")
                {
                    if (_isOrbMode || _nativeDragging) return;
                    POINT mouse;
                    RECT frame;
                    if (!Native.GetCursorPos(out mouse) || !Native.GetWindowRect(_petWin.Handle, out frame)) return;
                    double x = 0, y = 0;
                    bool grabbed = TryGetDouble(body, "grabX", out x) && TryGetDouble(body, "grabY", out y);
                    int logW, logH;
                    GetCurrentPetLogicalDims(out logW, out logH);
                    BeginNativeDrag(mouse, grabbed ? mouse.X - ScalePx(x, scale) : frame.Left,
                        grabbed ? mouse.Y - ScalePx(logH - y, scale) : frame.Top);
                }
                else if (type == "dragRelease")
                {
                    int pressId = (int)GetDouble(body, "pressId", 0);
                    if (pressId != 0 && pressId != _dragPressId) return;
                    if (_dragPressed) FinishPendingPress();
                    else FinishNativeDrag();
                }
                else if (type == "dragCancel")
                {
                    _dragPressed = false;
                    _dragPressId = 0;
                    _nativeDragging = false;
                    _dragVelX = 0;
                    _landCoastActive = false;
                    _dragQuiet = false;
                }
                else if (type == "setName")
                {
                    string name = GetString(body, "name").Trim();
                    if (name.Length > 0 && name.Length <= 48) { _petName = name; _petWin.Text = name; _panelWin.Text = name + " · StarPet"; }
                }
                else if (type == "edgeConfig")
                {
                    _edgeDockEnabled = GetBool(body, "enabled", true);
                    if (!_edgeDockEnabled) UndockEdge(true);
                }
                else if (type == "edgeUndock") { UndockEdge(true); }
                else if (type == "viewportRequest")
                {
                    _lastViewport = ""; _lastViewportAt = 0; PublishViewport();
                    if (_catHover) EvalPetJs("window.__petSetHover && window.__petSetHover(true);");
                    _hitDirty = true;
                }
                else if (type == "hitMasks")
                {
                    object catalog;
                    if (body.TryGetValue("catalog", out catalog)) CacheMasks(catalog);
                }
                else if (type == "hitPose")
                {
                    _hitPose = GetString(body, "key");
                    _hitFlipped = GetBool(body, "flipped", false);
                    _hitDirty = true;
                }
                else if (type == "hitRegions")
                {
                    object boxes, bridge;
                    _hitBoxes.Clear();
                    if (body.TryGetValue("boxes", out boxes) && boxes is IEnumerable)
                    {
                        foreach (object value in (IEnumerable)boxes)
                        {
                            var box = HitBox.Read(value);
                            if (box != null) _hitBoxes.Add(box);
                        }
                    }
                    _hitBridge = body.TryGetValue("bridge", out bridge) ? HitBox.Read(bridge) : null;
                    _hitDirty = true;
                }
                else if (type == "setWand")
                {
                    _wandActive = GetBool(body, "active", false);
                    _hitDirty = true;
                    if (_wandActive) UndockEdge(true);
                    _lastWandTickMs = 0;
                    if (!_wandActive)
                    {
                        _lastWandSentInside = false;
                        _lastWandSentNear = false;
                        _lastWandSentX = -9999;
                        _lastWandSentY = -9999;
                    }
                }
                else if (type == "strollState")
                {
                    bool stActive = GetBool(body, "active", false);
                    double stVx = GetDouble(body, "vx", 0);
                    double stVy = GetDouble(body, "vy", 0);
                    if (stActive && !_isOrbMode && !_nativeDragging && (Math.Abs(stVx) > 0.1 || Math.Abs(stVy) > 0.1))
                    {
                        UndockEdge(true);
                        _nativeStrolling = true;
                        _nativeStrollVx = stVx;
                        _nativeStrollVy = stVy;
                        _lastStrollTickMs = NowMs();
                    }
                    else
                    {
                        _nativeStrolling = false;
                        _nativeStrollVx = 0;
                        _nativeStrollVy = 0;
                    }
                }
                else if (type == "drag")
                {
                    double dx = GetDouble(body, "dx", 0);
                    double dy = GetDouble(body, "dy", 0);
                    RECT f;
                    if (!Native.GetWindowRect(_petWin.Handle, out f)) return;
                    RECT wa = PetWorkArea(f, scale);
                    var limits = PetGeometry.Limits(wa, _savedSizeH, f.Width, f.Height, scale, _isOrbMode);
                    int minX = limits.MinX, maxX = limits.MaxX, minY = limits.MinY, maxY = limits.MaxY;
                    int nx = Math.Max(minX, Math.Min(maxX, f.Left + ScalePx(dx, scale)));
                    int ny = Math.Max(minY, Math.Min(maxY, f.Top + ScalePx(dy, scale)));
                    MovePetWindowOrigin(nx, ny);
                    if (!_isOrbMode) { _savedFullX = nx; _savedFullY = ny; }
                    _strollSubX = nx; _strollSubY = ny; _hasStrollSub = true;
                    if (_isPanelOpen) PositionPanelNearPet();
                }
                else if (type == "strollStep")
                {
                    if (_isOrbMode || _nativeDragging || _edgeSide != "none" || _edgeAnimating) return;
                    double sdx = GetDouble(body, "dx", 0) * scale;
                    double sdy = GetDouble(body, "dy", 0) * scale;
                    RECT sf;
                    if (!Native.GetWindowRect(_petWin.Handle, out sf)) return;
                    RECT wa = PetWorkArea(sf, scale);
                    var strollLimits = PetGeometry.Limits(wa, _savedSizeH, sf.Width, sf.Height, scale, false);
                    int minXS = strollLimits.MinX, maxXS = strollLimits.MaxX;
                    int minYS = strollLimits.MinY, maxYS = strollLimits.MaxY;
                    if (!_hasStrollSub || Math.Abs(_strollSubX - sf.Left) > 3) _strollSubX = sf.Left;
                    _hasStrollSub = true;
                    double rawX = _strollSubX + sdx;
                    double rawY = sf.Top - sdy; // AppKit strollStep dy was +up
                    string hitSide = "";
                    if (sdx < 0 && rawX <= minXS) { rawX = minXS; hitSide = "left"; }
                    else if (sdx > 0 && rawX >= maxXS) { rawX = maxXS; hitSide = "right"; }
                    _strollSubX = rawX;
                    rawY = Math.Max(minYS, Math.Min(maxYS, rawY));
                    int snx = (int)Math.Round(rawX);
                    int sny = (int)Math.Round(rawY);
                    MovePetWindowOrigin(snx, sny);
                    _savedFullX = snx; _savedFullY = sny;
                    if (_isPanelOpen) PositionPanelNearPet();
                    if (hitSide.Length > 0) EvalPetJs("window.__petOnBoundary && window.__petOnBoundary('" + hitSide + "');");
                }
                else if (type == "floatOffset")
                {
                    if (_isOrbMode || _nativeDragging || _edgeSide != "none" || _edgeAnimating) return;
                    double offX = GetDouble(body, "x", 0);
                    double offY = GetDouble(body, "y", 0); // positive = UP
                    RECT ff;
                    if (!Native.GetWindowRect(_petWin.Handle, out ff)) return;
                    RECT wa = PetWorkArea(ff, scale);
                    var floatLimits = PetGeometry.Limits(wa, _savedSizeH, ff.Width, ff.Height, scale, false);
                    int fx = Math.Max(floatLimits.MinX, Math.Min(floatLimits.MaxX, _savedFullX + ScalePx(offX, scale)));
                    int fy = Math.Max(floatLimits.MinY, Math.Min(floatLimits.MaxY, _savedFullY - ScalePx(offY, scale)));
                    MovePetWindowOrigin(fx, fy);
                    if (_isPanelOpen) PositionPanelNearPet();
                }
                else if (type == "setSize")
                {
                    int targetSize = (int)Math.Round(GetDouble(body, "size", 240));
                    targetSize = Math.Max(180, Math.Min(340, targetSize));
                    if (targetSize == _savedSizeH) return;
                    int previousSize = _savedSizeH;
                    if (_isOrbMode) { _savedSizeH = targetSize; return; }
                    RECT cur;
                    if (!Native.GetWindowRect(_petWin.Handle, out cur)) return;
                    RECT resizedWork = PetWorkArea(cur, scale);
                    _savedSizeH = targetSize;
                    int logW, logH;
                    CalcPetLogicalDims(_savedSizeH, out logW, out logH);
                    int physW = ScalePx(logW, scale);
                    int physH = ScalePx(logH, scale);
                    int rx = (int)Math.Round(cur.Left + (cur.Width - physW) / 2.0);
                    RECT oldVisual = PetGeometry.Visual(previousSize, cur.Width, cur.Height, scale, false);
                    RECT newVisual = PetGeometry.Visual(targetSize, physW, physH, scale, false);
                    int ry = cur.Top + oldVisual.Bottom - newVisual.Bottom; // Anchor visible feet, not the stage.
                    var resizedLimits = PetGeometry.Limits(resizedWork, targetSize, physW, physH, scale, false);
                    rx = Math.Max(resizedLimits.MinX, Math.Min(resizedLimits.MaxX, rx));
                    ry = Math.Max(resizedLimits.MinY, Math.Min(resizedLimits.MaxY, ry));
                    _savedFullX = rx; _savedFullY = ry;
                    _strollSubX = rx; _strollSubY = ry; _hasStrollSub = true;
                    SetPetWindowPhysicalRect(rx, ry, physW, physH);
                    if (_edgeSide != "none") BeginEdgeMotion();
                    if (_isPanelOpen) PositionPanelNearPet();
                }
                else if (type == "panelToggle")
                {
                    SetPanelOpenState(!_isPanelOpen);
                }
                else if (type == "panel")
                {
                    SetPanelOpenState(GetBool(body, "open", false));
                }
                else if (type == "setBound")
                {
                    _boundToAgy = GetBool(body, "bound", false);
                    SyncBindingTick();
                }
                else if (type == "dock")
                {
                    UndockEdge(false);
                    _nativeStrolling = false;
                    _nativeStrollVx = 0;
                    _nativeStrollVy = 0;
                    RECT beforeF;
                    Native.GetWindowRect(_petWin.Handle, out beforeF);
                    DockToAntigravity();
                    RECT afterF;
                    Native.GetWindowRect(_petWin.Handle, out afterF);
                    _strollSubX = afterF.Left; _strollSubY = afterF.Top; _hasStrollSub = true;
                    double dxDock = (afterF.Left - beforeF.Left) / scale;
                    double dyDock = (afterF.Top - beforeF.Top) / scale;
                    int distDock = (int)Math.Round(Math.Sqrt(dxDock * dxDock + dyDock * dyDock));
                    EvalPetJs("window.__petOnDock && window.__petOnDock(" + distDock + ");");
                }
                else if (type == "focusAgy")
                {
                    IntPtr agyHwnd;
                    RECT agyRect;
                    HashSet<uint> agyPids;
                    if (FindAntigravityMainWindow(out agyHwnd, out agyRect, out agyPids) && agyHwnd != IntPtr.Zero)
                    {
                        if (Native.IsIconic(agyHwnd)) Native.ShowWindow(agyHwnd, Native.SW_RESTORE);
                        Native.SetForegroundWindow(agyHwnd);
                    }
                }
                else if (type == "hide")
                {
                    ApplyVisibility(false, GetBool(body, "orb", false), false);
                }
                else if (type == "show")
                {
                    ApplyVisibility(true, false, GetBool(body, "entrance", false));
                }
                else if (type == "close")
                {
                    ApplyVisibility(false, GetBool(body, "orb", false), false);
                    PostCompanion("/api/pet-visibility", "{\"visible\":false}");
                }
                else if (type == "quit")
                {
                    ExitThread();
                }
            }
            catch (Exception ex)
            {
                Log("OnWebMessage error: " + ex.Message);
            }
            finally { UpdateMotionCadence(); }
        }

        protected override void ExitThreadCore()
        {
            try { _fastTimer.Stop(); } catch { }
            try { _bindTimer.Stop(); } catch { }
            try { if (_petCtrl != null) _petCtrl.Close(); } catch { }
            try { if (_panelCtrl != null) _panelCtrl.Close(); } catch { }
            try { if (_petWin != null && !_petWin.IsDisposed) _petWin.Dispose(); } catch { }
            try { if (_panelWin != null && !_panelWin.IsDisposed) _panelWin.Dispose(); } catch { }
            base.ExitThreadCore();
        }
    }

    #endregion

    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            Native.EnablePerMonitorDpi();

            int port = 19829;
            string envPort = Environment.GetEnvironmentVariable("HAKIMI_PORT");
            int parsedEnvPort;
            if (!string.IsNullOrEmpty(envPort) && int.TryParse(envPort, out parsedEnvPort) && parsedEnvPort > 0)
            {
                port = parsedEnvPort;
            }
            string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            int companionPid = 0;

            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--port" && i + 1 < args.Length)
                {
                    int p;
                    if (int.TryParse(args[++i], out p) && p > 0) port = p;
                }
                else if (args[i] == "--base-dir" && i + 1 < args.Length)
                {
                    string d = args[++i];
                    if (Directory.Exists(d)) baseDir = d;
                }
                else if (args[i] == "--companion-pid" && i + 1 < args.Length)
                {
                    int pid;
                    if (int.TryParse(args[++i], out pid) && pid > 0) companionPid = pid;
                }
            }

            bool createdNew;
            using (var mutex = new Mutex(true, @"Local\AntigravityHakimiFloatingPetWin_" + port, out createdNew))
            {
                if (!createdNew) return 0; // Already running

                Native.timeBeginPeriod(1);
                try
                {
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    Application.Run(new HakimiPetApp(port, baseDir, companionPid));
                }
                finally
                {
                    Native.timeEndPeriod(1);
                    try { mutex.ReleaseMutex(); } catch { }
                }
            }
            return Environment.ExitCode;
        }
    }
}
