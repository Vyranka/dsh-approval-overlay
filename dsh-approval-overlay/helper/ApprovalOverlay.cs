using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace DshApprovalOverlay
{
    internal sealed class ApprovalItem
    {
        public string Id = "";
        public string Tool = "";
        public string Reason = "";
        public string Arguments = "";
        public bool Subagent;
        public string SessionPath = "";
        public string SessionLabel = "";
        public string Kind = "approval";
        public string Status = "";
        public string RequestId = "";
        public string SessionId = "";
        public string CallId = "";
        public bool Silent;
    }

    internal sealed class CompletionNotice
    {
        public string Id = "";
        public string Title = "";
        public string SessionLabel = "";
        public string SessionPath = "";
        public string Status = "";
        public string Summary = "";
    }

    internal sealed class AutoNotice
    {
        public string Id = "";
        public string Mode = "";
        public string Tool = "";
        public string Reason = "";
        public string Summary = "";
        public bool Subagent;
        public string SessionLabel = "";
        public string SessionPath = "";
    }

    internal static class Native
    {
        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO info);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int command);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool BringWindowToTop(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

        [DllImport("dwmapi.dll")]
        public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        private static IntPtr WindowForProcess(int processId)
        {
            if (processId <= 0) return IntPtr.Zero;
            try
            {
                Process process = Process.GetProcessById(processId);
                IntPtr handle = process.MainWindowHandle;
                if (handle != IntPtr.Zero && IsWindowVisible(handle)) return handle;
            }
            catch
            {
            }
            return IntPtr.Zero;
        }

        private static IntPtr FallbackWindowForProcess(int processId)
        {
            if (processId <= 0) return IntPtr.Zero;
            IntPtr best = IntPtr.Zero;
            long bestArea = 0;
            EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!IsWindowVisible(hWnd)) return true;
                if (GetWindowTextLength(hWnd) == 0) return true;
                uint pid;
                GetWindowThreadProcessId(hWnd, out pid);
                if (pid != (uint)processId) return true;
                RECT rect;
                if (!GetWindowRect(hWnd, out rect)) return true;
                long width = Math.Max(0, rect.Right - rect.Left);
                long height = Math.Max(0, rect.Bottom - rect.Top);
                long area = width * height;
                if (area > bestArea)
                {
                    bestArea = area;
                    best = hWnd;
                }
                return true;
            }, IntPtr.Zero);
            return best;
        }

        public static bool ActivateDshWindow(int hostPid, int parentPid)
        {
            IntPtr target = WindowForProcess(parentPid);
            if (target == IntPtr.Zero) target = WindowForProcess(hostPid);
            if (target == IntPtr.Zero) target = FallbackWindowForProcess(parentPid);
            if (target == IntPtr.Zero) target = FallbackWindowForProcess(hostPid);
            if (target == IntPtr.Zero) return false;
            try
            {
                if (IsIconic(target)) ShowWindow(target, 9);
                else ShowWindow(target, 5);
                BringWindowToTop(target);
                return SetForegroundWindow(target);
            }
            catch
            {
                return false;
            }
        }
    }

    /// <summary>DSH light/dark tokens used by the native approval card.</summary>
    internal sealed class Palette
    {
        public Color Card;
        public Color StripFill;
        public Color StripText;
        public Color Border;
        public Color SuccessStripFill;
        public Color SuccessStripText;
        public Color SuccessBorder;
        public Color TextPrimary;
        public Color TextSecondary;
        public Color TextTertiary;
        public Color Link;
        public Color PrimaryFill;
        public Color PrimaryHover;
        public Color PrimaryText;
        public Color OutlineBorder;
        public Color Hover;
        public Color Active;
        public Color DangerHover;
        public Color ErrorText;

        public static readonly Palette Light = CreateLight();
        public static readonly Palette Dark = CreateDark();

        public static Palette Detect()
        {
            try
            {
                using (Microsoft.Win32.RegistryKey key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"))
                {
                    if (key != null)
                    {
                        object value = key.GetValue("AppsUseLightTheme");
                        if (value is int) return ((int)value) != 0 ? Light : Dark;
                    }
                }
            }
            catch
            {
            }
            return Light;
        }

        private static Palette CreateLight()
        {
            Palette p = new Palette();
            p.Card = Color.FromArgb(255, 255, 255);
            p.StripFill = Color.FromArgb(254, 245, 231);
            p.StripText = Color.FromArgb(245, 158, 11);
            p.Border = Color.FromArgb(247, 173, 49);
            p.SuccessStripFill = Color.FromArgb(230, 250, 237);
            p.SuccessStripText = Color.FromArgb(34, 197, 94);
            p.SuccessBorder = Color.FromArgb(78, 209, 126);
            p.TextPrimary = Color.FromArgb(15, 17, 21);
            p.TextSecondary = Color.FromArgb(97, 102, 107);
            p.TextTertiary = Color.FromArgb(129, 133, 140);
            p.Link = Color.FromArgb(65, 118, 230);
            p.PrimaryFill = Color.FromArgb(15, 17, 21);
            p.PrimaryHover = Color.FromArgb(67, 69, 74);
            p.PrimaryText = Color.FromArgb(255, 255, 255);
            p.OutlineBorder = Color.FromArgb(31, 0, 0, 0);
            p.Hover = Color.FromArgb(15, 38, 49, 72);
            p.Active = Color.FromArgb(26, 38, 49, 72);
            p.DangerHover = Color.FromArgb(13, 236, 19, 19);
            p.ErrorText = Color.FromArgb(236, 19, 19);
            return p;
        }

        private static Palette CreateDark()
        {
            Palette p = new Palette();
            p.Card = Color.FromArgb(44, 44, 46);
            p.StripFill = Color.FromArgb(39, 36, 31);
            p.StripText = Color.FromArgb(245, 158, 11);
            p.Border = Color.FromArgb(247, 173, 49);
            p.SuccessStripFill = Color.FromArgb(35, 60, 44);
            p.SuccessStripText = Color.FromArgb(34, 197, 94);
            p.SuccessBorder = Color.FromArgb(78, 209, 126);
            p.TextPrimary = Color.FromArgb(249, 250, 251);
            p.TextSecondary = Color.FromArgb(207, 211, 214);
            p.TextTertiary = Color.FromArgb(173, 178, 184);
            p.Link = Color.FromArgb(122, 170, 255);
            p.PrimaryFill = Color.FromArgb(249, 250, 251);
            p.PrimaryHover = Color.FromArgb(235, 238, 242);
            p.PrimaryText = Color.FromArgb(15, 17, 21);
            p.OutlineBorder = Color.FromArgb(41, 255, 255, 255);
            p.Hover = Color.FromArgb(20, 255, 255, 255);
            p.Active = Color.FromArgb(36, 255, 255, 255);
            p.DangerHover = Color.FromArgb(38, 242, 90, 90);
            p.ErrorText = Color.FromArgb(242, 90, 90);
            return p;
        }
    }

    internal static class DrawingUtil
    {
        public static GraphicsPath RoundedRect(RectangleF rect, float radius)
        {
            GraphicsPath path = new GraphicsPath();
            float r = Math.Max(0f, Math.Min(radius, Math.Min(rect.Width, rect.Height) / 2f));
            if (r <= 0.01f)
            {
                path.AddRectangle(rect);
                path.CloseFigure();
                return path;
            }
            float d = r * 2f;
            path.AddArc(rect.X, rect.Y, d, d, 180f, 90f);
            path.AddArc(rect.Right - d, rect.Y, d, d, 270f, 90f);
            path.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0f, 90f);
            path.AddArc(rect.X, rect.Bottom - d, d, d, 90f, 90f);
            path.CloseFigure();
            return path;
        }

        public static Color Mix(Color foreground, Color background, float backgroundWeight)
        {
            float w = Math.Max(0f, Math.Min(1f, backgroundWeight));
            float fw = 1f - w;
            int a = (int)Math.Round(foreground.A * fw + background.A * w);
            int r = (int)Math.Round(foreground.R * fw + background.R * w);
            int g = (int)Math.Round(foreground.G * fw + background.G * w);
            int b = (int)Math.Round(foreground.B * fw + background.B * w);
            return Color.FromArgb(a, r, g, b);
        }
    }

    internal enum ActionButtonKind
    {
        Primary,
        Outline,
        Link,
    }

    /// <summary>A DSH-token button that paints rounded, DPI-aware surfaces itself.</summary>
    internal sealed class ActionButton : Button
    {
        private readonly ActionButtonKind kind;
        private Palette palette;
        private bool hover;
        private bool pressed;
        private bool dangerHover;

        public ActionButton(ActionButtonKind kind)
        {
            this.kind = kind;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            UseVisualStyleBackColor = false;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.SupportsTransparentBackColor, true);
            Cursor = Cursors.Hand;
            TabStop = true;
        }

        public bool DangerHover
        {
            get { return dangerHover; }
            set { dangerHover = value; Invalidate(); }
        }

        public void ApplyPalette(Palette value)
        {
            palette = value;
            BackColor = value.Card;
            ForeColor = value.TextPrimary;
            Invalidate();
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            Invalidate();
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            hover = true;
            Invalidate();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            hover = false;
            pressed = false;
            Invalidate();
            base.OnMouseLeave(e);
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                pressed = true;
                Invalidate();
            }
            base.OnMouseDown(e);
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            pressed = false;
            Invalidate();
            base.OnMouseUp(e);
        }

        protected override void OnGotFocus(EventArgs e)
        {
            base.OnGotFocus(e);
            Invalidate();
        }

        protected override void OnLostFocus(EventArgs e)
        {
            base.OnLostFocus(e);
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (palette == null)
            {
                base.OnPaint(e);
                return;
            }
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(palette.Card);

            float radius = Height / 3f;
            RectangleF rect = new RectangleF(0.5f, 0.5f, Width - 1f, Height - 1f);
            Color fill = Color.Transparent;
            Color border = Color.Transparent;
            Color text = palette.TextPrimary;
            bool enabled = Enabled;

            if (kind == ActionButtonKind.Primary)
            {
                if (!enabled)
                {
                    fill = DrawingUtil.Mix(palette.PrimaryFill, palette.Card, 0.6f);
                    text = DrawingUtil.Mix(palette.PrimaryText, palette.Card, 0.6f);
                }
                else
                {
                    fill = (hover || pressed) ? palette.PrimaryHover : palette.PrimaryFill;
                    text = palette.PrimaryText;
                }
            }
            else if (kind == ActionButtonKind.Outline)
            {
                if (!enabled)
                {
                    fill = palette.Card;
                    border = DrawingUtil.Mix(palette.OutlineBorder, palette.Card, 0.6f);
                    text = DrawingUtil.Mix(palette.TextPrimary, palette.Card, 0.6f);
                }
                else if (hover)
                {
                    if (dangerHover)
                    {
                        fill = palette.DangerHover;
                        text = palette.ErrorText;
                    }
                    else
                    {
                        fill = palette.Hover;
                        border = palette.OutlineBorder;
                        text = palette.TextPrimary;
                    }
                }
                else
                {
                    fill = palette.Card;
                    border = palette.OutlineBorder;
                    text = palette.TextPrimary;
                }
            }
            else
            {
                if (!enabled)
                {
                    text = DrawingUtil.Mix(palette.Link, palette.Card, 0.6f);
                }
                else
                {
                    fill = pressed ? palette.Active : (hover ? palette.Hover : Color.Transparent);
                    text = palette.Link;
                }
            }

            if (fill.A > 0)
            {
                using (GraphicsPath path = DrawingUtil.RoundedRect(rect, radius))
                using (SolidBrush brush = new SolidBrush(fill))
                {
                    g.FillPath(brush, path);
                }
            }
            if (border.A > 0)
            {
                using (GraphicsPath path = DrawingUtil.RoundedRect(rect, radius))
                using (Pen pen = new Pen(border, Math.Max(1f, Height / 36f)))
                {
                    g.DrawPath(pen, path);
                }
            }
            if (Focused && ShowFocusCues)
            {
                RectangleF ring = new RectangleF(1.5f, 1.5f, Width - 3f, Height - 3f);
                using (GraphicsPath path = DrawingUtil.RoundedRect(ring, Math.Max(0f, radius - 1f)))
                using (Pen pen = new Pen(palette.Link, Math.Max(1f, Height / 72f)))
                {
                    g.DrawPath(pen, path);
                }
            }

            TextRenderer.DrawText(g, Text, Font, ClientRectangle, text,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);
        }
    }

    internal sealed class OverlayForm : Form
    {
        private const int LogicalWidth = 380;
        private const int Pad = 16;
        private const int StripHeight = 38;
        private const int Radius = 20;
        private const int ButtonHeight = 36;
        private const int LabelHeight = 18;
        private const int StatusSlot = 10;
        private const int StatusDot = 6;
        private const int StatusGap = 8;
        private const int BodyTopGap = 12;
        private const int BodyGap = 6;
        private const int ActionGap = 14;
        private const int BottomPad = 14;
        private const int ReasonMaxHeight = 132;
        private const int DetailMaxHeight = 180;
        private const int CompletionBottomPad = 16;
        private const int EnterAnimationMs = 240;
        private const int SlideOffsetX = 24;
        private const int SlideOffsetY = 18;
        private const int SoundDelayMs = 110;

        private readonly OverlayApplication app;
        private readonly float scale;
        private Palette palette;
        private readonly Label statusLabel;
        private readonly Label queueLabel;
        private readonly Label metaLabel;
        private readonly Label summaryLabel;
        private readonly TextBox reasonBox;
        private readonly TextBox detailBox;
        private readonly ActionButton sameButton;
        private readonly ActionButton rejectButton;
        private readonly ActionButton allowButton;
        private readonly ActionButton openButton;
        private readonly ToolTip toolTip;
        private readonly Font baseFont;
        private readonly Font headlineFont;
        private readonly Font buttonFont;
        private readonly Font codeFont;
        private readonly System.Windows.Forms.Timer entranceTimer;
        private readonly System.Windows.Forms.Timer soundTimer;
        private readonly Stopwatch entranceClock = new Stopwatch();
        private Point entranceFrom;
        private Point entranceTo;
        private bool completionMode;
        private bool completionPartial;
        private bool autoMode;
        private bool hasDetail;
        private int queueCount;
        private bool allowClose;
        private bool buttonsEnabled = true;

        public bool AllowClose
        {
            get { return allowClose; }
            set { allowClose = value; }
        }

        public bool ButtonsEnabled
        {
            get { return buttonsEnabled; }
        }

        public OverlayForm(OverlayApplication app)
        {
            this.app = app;
            using (Graphics screenGraphics = Graphics.FromHwnd(IntPtr.Zero))
            {
                scale = screenGraphics.DpiX / 96f;
            }
            if (scale <= 0f) scale = 1f;
            palette = Palette.Detect();

            baseFont = new Font("Microsoft YaHei UI", 9.75f, FontStyle.Regular, GraphicsUnit.Point);
            headlineFont = new Font("Microsoft YaHei UI", 11.25f, FontStyle.Regular, GraphicsUnit.Point);
            buttonFont = new Font("Microsoft YaHei UI", 10.5f, FontStyle.Regular, GraphicsUnit.Point);
            codeFont = new Font("Consolas", 9.75f, FontStyle.Regular, GraphicsUnit.Point);

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            // Let WinForms own the topmost state; a raw SetWindowPos can be undone by later bounds/opacity updates.
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;
            Text = "DSH 权限请求";
            Font = baseFont;
            BackColor = palette.Card;
            ForeColor = palette.TextPrimary;
            DoubleBuffered = true;
            ClientSize = new Size(S(LogicalWidth), S(210));

            statusLabel = new Label();
            statusLabel.AutoSize = false;
            statusLabel.UseMnemonic = false;
            statusLabel.Text = "等待审批";
            statusLabel.Font = baseFont;
            statusLabel.ForeColor = palette.StripText;
            statusLabel.BackColor = palette.StripFill;
            statusLabel.TextAlign = ContentAlignment.MiddleLeft;
            Controls.Add(statusLabel);

            queueLabel = new Label();
            queueLabel.AutoSize = false;
            queueLabel.UseMnemonic = false;
            queueLabel.Font = baseFont;
            queueLabel.ForeColor = palette.TextSecondary;
            queueLabel.BackColor = palette.StripFill;
            queueLabel.TextAlign = ContentAlignment.MiddleLeft;
            queueLabel.Visible = false;
            Controls.Add(queueLabel);

            metaLabel = new Label();
            metaLabel.AutoSize = false;
            metaLabel.UseMnemonic = false;
            metaLabel.AutoEllipsis = true;
            metaLabel.Font = baseFont;
            metaLabel.ForeColor = palette.TextSecondary;
            metaLabel.BackColor = palette.StripFill;
            metaLabel.TextAlign = ContentAlignment.MiddleRight;
            Controls.Add(metaLabel);

            reasonBox = new TextBox();
            reasonBox.Multiline = true;
            reasonBox.ReadOnly = true;
            reasonBox.BorderStyle = BorderStyle.None;
            reasonBox.WordWrap = true;
            reasonBox.ScrollBars = ScrollBars.None;
            reasonBox.TabStop = false;
            reasonBox.ShortcutsEnabled = true;
            reasonBox.Font = headlineFont;
            reasonBox.BackColor = palette.Card;
            reasonBox.ForeColor = palette.TextPrimary;
            reasonBox.AccessibleName = "申请理由";
            Controls.Add(reasonBox);

            detailBox = new TextBox();
            detailBox.Multiline = true;
            detailBox.ReadOnly = true;
            detailBox.BorderStyle = BorderStyle.None;
            detailBox.WordWrap = true;
            detailBox.ScrollBars = ScrollBars.None;
            detailBox.TabStop = false;
            detailBox.ShortcutsEnabled = true;
            detailBox.Font = codeFont;
            detailBox.BackColor = palette.Card;
            detailBox.ForeColor = palette.TextSecondary;
            detailBox.AccessibleName = "请求内容";
            Controls.Add(detailBox);

            summaryLabel = new Label();
            summaryLabel.AutoSize = false;
            summaryLabel.UseMnemonic = false;
            summaryLabel.Font = baseFont;
            summaryLabel.ForeColor = palette.TextSecondary;
            summaryLabel.BackColor = palette.Card;
            summaryLabel.TextAlign = ContentAlignment.MiddleLeft;
            summaryLabel.AccessibleName = "任务状态";
            summaryLabel.Visible = false;
            Controls.Add(summaryLabel);

            sameButton = new ActionButton(ActionButtonKind.Link);
            sameButton.Text = "同类都允许";
            sameButton.Font = baseFont;
            sameButton.ApplyPalette(palette);
            sameButton.Click += delegate { app.AnswerCurrent("allow-same"); };
            Controls.Add(sameButton);

            rejectButton = new ActionButton(ActionButtonKind.Outline);
            rejectButton.Text = "拒绝";
            rejectButton.Font = buttonFont;
            rejectButton.DangerHover = true;
            rejectButton.ApplyPalette(palette);
            rejectButton.Click += delegate { app.AnswerCurrent("reject"); };
            Controls.Add(rejectButton);

            allowButton = new ActionButton(ActionButtonKind.Primary);
            allowButton.Text = "允许一次";
            allowButton.Font = buttonFont;
            allowButton.ApplyPalette(palette);
            allowButton.Click += delegate { app.AnswerCurrent("allow"); };
            Controls.Add(allowButton);

            openButton = new ActionButton(ActionButtonKind.Primary);
            openButton.Text = "前往";
            openButton.Font = buttonFont;
            openButton.ApplyPalette(palette);
            openButton.AccessibleName = "前往 DSH 查看";
            openButton.Click += delegate { app.ActivateCurrentReminder(); };
            Controls.Add(openButton);

            Click += delegate { app.ActivateCurrentReminder(); };
            reasonBox.MouseClick += delegate { app.ActivateCurrentReminder(); };
            statusLabel.MouseClick += delegate { app.ActivateCurrentReminder(); };
            metaLabel.MouseClick += delegate { app.ActivateCurrentReminder(); };

            toolTip = new ToolTip();
            toolTip.AutoPopDelay = 10000;
            toolTip.InitialDelay = 400;
            toolTip.ReshowDelay = 150;
            toolTip.ShowAlways = true;

            entranceTimer = new System.Windows.Forms.Timer();
            entranceTimer.Interval = 15;
            entranceTimer.Tick += delegate { TickEntranceAnimation(); };
            soundTimer = new System.Windows.Forms.Timer();
            soundTimer.Tick += delegate { soundTimer.Stop(); PlayNotificationSound(); };

            AcceptButton = null;
            CancelButton = null;
            UpdateRegion();
        }

        private int S(float logicalPixels)
        {
            return (int)Math.Round(logicalPixels * scale);
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= 0x00000080; // WS_EX_TOOLWINDOW
                return cp;
            }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try
            {
                // A single custom-painted rounded border is the whole chrome. Suppress the
                // DWM frame border/corner treatment so Windows cannot add a second ring.
                int noBorder = unchecked((int)0xFFFFFFFE); // DWMWA_COLOR_NONE
                Native.DwmSetWindowAttribute(Handle, 34, ref noBorder, 4); // DWMWA_BORDER_COLOR
                int doNotRound = 1; // DWMWCP_DONOTROUND
                Native.DwmSetWindowAttribute(Handle, 33, ref doNotRound, 4); // DWMWA_WINDOW_CORNER_PREFERENCE
            }
            catch
            {
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!allowClose)
            {
                e.Cancel = true;
            }
            base.OnFormClosing(e);
        }

        protected override void OnVisibleChanged(EventArgs e)
        {
            if (!Visible) StopPresentationTimers();
            base.OnVisibleChanged(e);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                StopPresentationTimers();
                if (entranceTimer != null) entranceTimer.Dispose();
                if (soundTimer != null) soundTimer.Dispose();
                if (toolTip != null) toolTip.Dispose();
            }
            base.Dispose(disposing);
        }

        private void UpdateRegion()
        {
            if (ClientSize.Width <= 0 || ClientSize.Height <= 0) return;
            using (GraphicsPath path = DrawingUtil.RoundedRect(new RectangleF(0f, 0f, Width, Height), S(Radius)))
            {
                Region old = Region;
                Region = new Region(path);
                if (old != null) old.Dispose();
            }
        }

        private void RefreshTheme()
        {
            Palette detected = Palette.Detect();
            if (ReferenceEquals(detected, palette)) return;
            palette = detected;
            BackColor = palette.Card;
            ForeColor = palette.TextPrimary;
            statusLabel.ForeColor = palette.StripText;
            statusLabel.BackColor = palette.StripFill;
            queueLabel.ForeColor = palette.TextSecondary;
            queueLabel.BackColor = palette.StripFill;
            metaLabel.ForeColor = palette.TextSecondary;
            metaLabel.BackColor = palette.StripFill;
            reasonBox.BackColor = palette.Card;
            reasonBox.ForeColor = palette.TextPrimary;
            detailBox.BackColor = palette.Card;
            detailBox.ForeColor = palette.TextSecondary;
            summaryLabel.BackColor = palette.Card;
            summaryLabel.ForeColor = palette.TextSecondary;
            sameButton.ApplyPalette(palette);
            rejectButton.ApplyPalette(palette);
            allowButton.ApplyPalette(palette);
            openButton.ApplyPalette(palette);
            ApplyModePalette();
            Invalidate();
        }

        private void ApplyModePalette()
        {
            bool successMode = autoMode || (completionMode && !completionPartial);
            Color stripFill = successMode ? palette.SuccessStripFill : palette.StripFill;
            Color stripText = successMode ? palette.SuccessStripText : palette.StripText;
            statusLabel.BackColor = stripFill;
            statusLabel.ForeColor = stripText;
            queueLabel.BackColor = stripFill;
            queueLabel.ForeColor = palette.TextSecondary;
            metaLabel.BackColor = stripFill;
            metaLabel.ForeColor = palette.TextSecondary;
        }

        internal static string FormatHeaderLabel(string tool, string sessionLabel, bool subagent)
        {
            string meta = tool ?? "";
            if (!string.IsNullOrEmpty(sessionLabel))
            {
                if (meta.Length > 0) meta += "·";
                meta += sessionLabel;
            }
            if (subagent)
            {
                if (meta.Length > 0) meta += "·";
                meta += "子代理";
            }
            return meta;
        }

        public void Present(ApprovalItem item, int queueCount)
        {
            BeginPresentationUpdate();
            this.queueCount = queueCount;
            completionMode = false;
            completionPartial = false;
            autoMode = false;
            summaryLabel.Text = "";
            RefreshTheme();
            Text = "DSH 权限请求";
            statusLabel.Text = "等待审批";
            reasonBox.AccessibleName = "申请理由";

            string reason = item.Reason.Length > 0 ? item.Reason : "（没有提供理由）";
            reasonBox.Text = NormalizeNewlines(reason);
            string detail = NormalizeNewlines(item.Arguments ?? "");
            detailBox.Text = detail;
            hasDetail = detail.Length > 0;
            detailBox.Visible = hasDetail;

            metaLabel.Text = FormatHeaderLabel(item.Tool, item.SessionLabel, item.Subagent);
            toolTip.SetToolTip(metaLabel, string.IsNullOrEmpty(item.SessionPath) ? item.SessionLabel : item.SessionPath);
            toolTip.SetToolTip(sameButton, string.Format("本聊天内所有 {0} 请求都允许；DSH 重启或插件重载后失效。", item.Tool));

            SetButtonsVisible(true);
            openButton.Visible = false;
            SetButtonsEnabled(true);
            UpdateQueueText();
            ApplyModePalette();
            LayoutCard();
            ShowWithEntranceAnimation(true);
            Invalidate();
        }

        public void PresentCompletion(CompletionNotice notice)
        {
            BeginPresentationUpdate();
            queueCount = 0;
            bool partial = notice != null && string.Equals(notice.Status, "partial", StringComparison.OrdinalIgnoreCase);
            completionMode = true;
            completionPartial = partial;
            autoMode = false;
            summaryLabel.Text = NormalizeNewlines(notice == null ? "" : notice.Summary ?? "");
            RefreshTheme();
            Text = partial ? "DSH 任务部分失败" : "DSH 任务已完成";
            statusLabel.Text = partial ? "任务部分失败" : "任务已完成";
            reasonBox.AccessibleName = "任务信息";
            reasonBox.Text = NormalizeNewlines(notice == null ? "" : notice.Title ?? "");
            hasDetail = false;
            detailBox.Text = "";
            detailBox.Visible = false;
            metaLabel.Text = notice == null ? "" : notice.SessionLabel ?? "";
            toolTip.SetToolTip(metaLabel, notice == null || string.IsNullOrEmpty(notice.SessionPath) ? metaLabel.Text : notice.SessionPath);

            SetButtonsVisible(false);
            openButton.Visible = false;
            UpdateQueueText();
            ApplyModePalette();
            LayoutCard();
            ShowWithEntranceAnimation(true);
            Invalidate();
        }

        public void PresentReminder(ApprovalItem item, int queueCount)
        {
            BeginPresentationUpdate();
            this.queueCount = queueCount;
            completionMode = false;
            completionPartial = false;
            autoMode = false;
            summaryLabel.Text = "";
            RefreshTheme();
            Text = item.Kind == "approval-reminder" ? "DSH 审批提醒" : "DSH 等待选择/确认";
            statusLabel.Text = string.IsNullOrEmpty(item.Status) ? "等待确认" : item.Status;
            reasonBox.AccessibleName = item.Kind == "approval-reminder" ? "审批提醒" : "问题与选项";
            reasonBox.Text = NormalizeNewlines(item.Reason ?? "");
            detailBox.Text = "";
            hasDetail = false;
            detailBox.Visible = false;
            metaLabel.Text = FormatHeaderLabel(item.Tool, item.SessionLabel, item.Subagent);
            toolTip.SetToolTip(metaLabel, string.IsNullOrEmpty(item.SessionPath) ? item.SessionLabel : item.SessionPath);
            SetButtonsVisible(false);
            openButton.Visible = true;
            openButton.Enabled = true;
            UpdateQueueText();
            ApplyModePalette();
            LayoutCard();
            ShowWithEntranceAnimation(!item.Silent);
            Invalidate();
        }

        public void PresentAuto(AutoNotice notice)
        {
            BeginPresentationUpdate();
            queueCount = 0;
            completionMode = false;
            completionPartial = false;
            autoMode = true;
            summaryLabel.Text = NormalizeNewlines(notice == null ? "" : notice.Summary ?? "");
            RefreshTheme();
            Text = "DSH 自动允许记录";
            statusLabel.Text = "已自动允许";
            reasonBox.AccessibleName = "自动允许记录";
            reasonBox.Text = NormalizeNewlines(notice == null ? "" : notice.Reason ?? "");
            hasDetail = false;
            detailBox.Text = "";
            detailBox.Visible = false;
            metaLabel.Text = notice == null ? "" : FormatHeaderLabel(notice.Tool, notice.SessionLabel, notice.Subagent);
            toolTip.SetToolTip(metaLabel, notice == null || string.IsNullOrEmpty(notice.SessionPath) ? metaLabel.Text : notice.SessionPath);
            SetButtonsVisible(false);
            openButton.Visible = false;
            UpdateQueueText();
            ApplyModePalette();
            LayoutCard();
            ShowWithEntranceAnimation(false);
            Invalidate();
        }

        private void BeginPresentationUpdate()
        {
            StopPresentationTimers();
            if (Visible) Opacity = 0.0;
        }

        private void StopPresentationTimers()
        {
            if (entranceTimer != null) entranceTimer.Stop();
            if (soundTimer != null) soundTimer.Stop();
        }

        private void SetButtonsVisible(bool visible)
        {
            sameButton.Visible = visible;
            rejectButton.Visible = visible;
            allowButton.Visible = visible;
        }

        private void ShowWithEntranceAnimation(bool playSound)
        {
            entranceTo = Location;
            entranceFrom = new Point(Location.X + S(SlideOffsetX), Location.Y + S(SlideOffsetY));
            Opacity = 0.0;
            Location = entranceFrom;
            if (!Visible) Show();
            Native.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0010);

            entranceClock.Reset();
            entranceClock.Start();
            entranceTimer.Start();
            soundTimer.Stop();
            if (playSound)
            {
                soundTimer.Interval = SoundDelayMs;
                soundTimer.Start();
            }
        }

        private void TickEntranceAnimation()
        {
            double fraction = entranceClock.Elapsed.TotalMilliseconds / EnterAnimationMs;
            if (fraction > 1.0) fraction = 1.0;
            if (fraction < 0.0) fraction = 0.0;
            double eased = 1.0 - Math.Pow(1.0 - fraction, 3.0);
            Location = new Point(
                (int)Math.Round(entranceFrom.X + (entranceTo.X - entranceFrom.X) * eased),
                (int)Math.Round(entranceFrom.Y + (entranceTo.Y - entranceFrom.Y) * eased));
            Opacity = eased;
            if (fraction >= 1.0)
            {
                entranceTimer.Stop();
                entranceClock.Stop();
                Opacity = 1.0;
                Location = entranceTo;
            }
        }

        private void PlayNotificationSound()
        {
            try
            {
                SystemSounds.Asterisk.Play();
            }
            catch
            {
            }
        }

        private static string NormalizeNewlines(string text)
        {
            if (string.IsNullOrEmpty(text)) return "";
            return text.Replace("\r\n", "\n").Replace('\r', '\n').Replace("\n", "\r\n");
        }

        public void UpdateQueueCount(int count)
        {
            queueCount = count;
            UpdateQueueText();
            LayoutHeader();
        }

        private void UpdateQueueText()
        {
            bool show = !completionMode && !autoMode && queueCount > 1;
            queueLabel.Text = show ? string.Format("另有 {0} 个等待", queueCount - 1) : "";
            queueLabel.Visible = show;
        }

        public void SetButtonsEnabled(bool enabled)
        {
            buttonsEnabled = enabled;
            sameButton.Enabled = enabled;
            rejectButton.Enabled = enabled;
            allowButton.Enabled = enabled;
        }

        private void LayoutHeader()
        {
            int stripHeight = S(StripHeight);
            int pad = S(Pad);
            int labelHeight = S(LabelHeight);
            int top = (stripHeight - labelHeight) / 2;
            int left = pad + S(StatusSlot) + S(StatusGap);

            int statusWidth = Math.Max(1, TextRenderer.MeasureText(statusLabel.Text, baseFont).Width + S(2));
            statusLabel.Bounds = new Rectangle(left, top, statusWidth, labelHeight);

            int queueWidth = 0;
            bool hasQueue = !completionMode && !autoMode && queueCount > 1;
            if (hasQueue && queueLabel.Text.Length > 0)
            {
                queueWidth = Math.Max(1, TextRenderer.MeasureText(queueLabel.Text, baseFont).Width + S(2));
            }
            queueLabel.Bounds = new Rectangle(statusLabel.Right + S(10), top, queueWidth, labelHeight);

            int metaLeft = (hasQueue ? queueLabel.Right : statusLabel.Right) + S(10);
            int metaWidth = Width - pad - metaLeft;
            if (metaWidth < 1) metaWidth = 1;
            metaLabel.Bounds = new Rectangle(metaLeft, top, metaWidth, labelHeight);
        }

        private int MeasureTextHeight(string text, Font font, int width, int maxHeight)
        {
            if (string.IsNullOrEmpty(text)) return 0;
            Size proposed = new Size(width, int.MaxValue);
            Size measured = TextRenderer.MeasureText(text, font, proposed, TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl | TextFormatFlags.NoPadding);
            int height = measured.Height + S(2);
            if (maxHeight > 0 && height > maxHeight) height = maxHeight;
            return height;
        }

        private void LayoutCard()
        {
            int cardWidth = S(LogicalWidth);
            int pad = S(Pad);
            int contentWidth = cardWidth - pad * 2;
            int stripHeight = S(StripHeight);
            int bodyTop = stripHeight + S(BodyTopGap);

            int reasonLimit = S(ReasonMaxHeight);
            int fullReasonHeight = MeasureTextHeight(reasonBox.Text, headlineFont, contentWidth, 0);
            int reasonHeight = Math.Min(fullReasonHeight, reasonLimit);
            reasonBox.ScrollBars = fullReasonHeight > reasonLimit ? ScrollBars.Vertical : ScrollBars.None;
            reasonBox.Visible = reasonHeight > 0;
            if (reasonHeight > 0) reasonBox.Bounds = new Rectangle(pad, bodyTop, contentWidth, reasonHeight);

            int summaryHeight = 0;
            int summaryTop = bodyTop + reasonHeight;
            bool transientMode = completionMode || autoMode;
            if (transientMode && !string.IsNullOrEmpty(summaryLabel.Text))
            {
                summaryTop = bodyTop + reasonHeight + (reasonHeight > 0 ? S(BodyGap) : 0);
                summaryHeight = MeasureTextHeight(summaryLabel.Text, baseFont, contentWidth, 0);
                summaryLabel.Bounds = new Rectangle(pad, summaryTop, contentWidth, summaryHeight);
            }
            summaryLabel.Visible = transientMode && summaryHeight > 0;

            int detailHeight = 0;
            if (hasDetail)
            {
                int detailLimit = S(DetailMaxHeight);
                int fullDetailHeight = MeasureTextHeight(detailBox.Text, codeFont, contentWidth, 0);
                detailHeight = Math.Min(fullDetailHeight, detailLimit);
                detailBox.ScrollBars = fullDetailHeight > detailLimit ? ScrollBars.Vertical : ScrollBars.None;
                detailBox.Bounds = new Rectangle(pad, bodyTop + reasonHeight + S(BodyGap), contentWidth, detailHeight);
            }

            int actionTop = 0;
            int cardHeight;
            if (transientMode)
            {
                if (summaryHeight > 0)
                {
                    cardHeight = summaryTop + summaryHeight + S(CompletionBottomPad);
                }
                else if (reasonHeight > 0)
                {
                    cardHeight = bodyTop + reasonHeight + S(CompletionBottomPad);
                }
                else
                {
                    cardHeight = stripHeight + S(CompletionBottomPad);
                }
            }
            else
            {
                actionTop = bodyTop + reasonHeight + (detailHeight > 0 ? S(BodyGap) + detailHeight : 0) + S(ActionGap);
                cardHeight = actionTop + S(ButtonHeight) + S(BottomPad);
            }
            if (ClientSize.Width != cardWidth || ClientSize.Height != cardHeight)
            {
                ClientSize = new Size(cardWidth, cardHeight);
            }
            UpdateRegion();

            LayoutHeader();

            if (!transientMode)
            {
                int buttonHeight = S(ButtonHeight);
                int linkTextWidth = TextRenderer.MeasureText(sameButton.Text, baseFont).Width;
                sameButton.Bounds = new Rectangle(pad - S(8), actionTop, linkTextWidth + S(16), buttonHeight);

                int rejectWidth = Math.Max(S(56), TextRenderer.MeasureText(rejectButton.Text, buttonFont).Width + S(28));
                int allowWidth = Math.Max(S(68), TextRenderer.MeasureText(allowButton.Text, buttonFont).Width + S(28));
                allowButton.Bounds = new Rectangle(cardWidth - pad - allowWidth, actionTop, allowWidth, buttonHeight);
                rejectButton.Bounds = new Rectangle(allowButton.Left - S(8) - rejectWidth, actionTop, rejectWidth, buttonHeight);

                int openWidth = Math.Max(S(68), TextRenderer.MeasureText(openButton.Text, buttonFont).Width + S(28));
                openButton.Bounds = new Rectangle(cardWidth - pad - openWidth, actionTop, openWidth, buttonHeight);
            }

            PositionOnForegroundMonitor();
        }

        public void PositionOnForegroundMonitor()
        {
            IntPtr foreground = Native.GetForegroundWindow();
            IntPtr monitor;
            if (foreground != IntPtr.Zero && foreground != Handle)
            {
                monitor = Native.MonitorFromWindow(foreground, 2);
            }
            else
            {
                monitor = Native.MonitorFromWindow(Handle, 2);
            }
            if (monitor == IntPtr.Zero)
            {
                monitor = Native.MonitorFromWindow(IntPtr.Zero, 1);
            }
            Rectangle area;
            Native.MONITORINFO info = new Native.MONITORINFO();
            info.cbSize = Marshal.SizeOf(typeof(Native.MONITORINFO));
            if (monitor != IntPtr.Zero && Native.GetMonitorInfo(monitor, ref info))
            {
                area = Rectangle.FromLTRB(info.rcWork.Left, info.rcWork.Top, info.rcWork.Right, info.rcWork.Bottom);
            }
            else
            {
                area = Screen.PrimaryScreen.WorkingArea;
            }
            int margin = S(16);
            int x = area.Right - Width - margin;
            int y = area.Bottom - Height - margin;
            if (x < area.Left + margin) x = area.Left + margin;
            if (y < area.Top + margin) y = area.Top + margin;
            Location = new Point(x, y);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            if (palette == null) return;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            bool successMode = autoMode || (completionMode && !completionPartial);
            Color stripFill = successMode ? palette.SuccessStripFill : palette.StripFill;
            Color stripText = successMode ? palette.SuccessStripText : palette.StripText;
            Color borderColor = successMode ? palette.SuccessBorder : palette.Border;
            using (SolidBrush stripBrush = new SolidBrush(stripFill))
            {
                e.Graphics.FillRectangle(stripBrush, 0, 0, Width, S(StripHeight));
            }
            using (SolidBrush dotBrush = new SolidBrush(stripText))
            {
                float dotSize = S(StatusDot);
                e.Graphics.FillEllipse(dotBrush, S(Pad) + S(2), (S(StripHeight) - dotSize) / 2f, dotSize, dotSize);
            }
            float penWidth = Math.Max(1f, scale);
            float inset = penWidth / 2f;
            RectangleF borderRect = new RectangleF(inset, inset, Width - penWidth, Height - penWidth);
            float borderRadius = Math.Max(0f, S(Radius) - inset);
            using (GraphicsPath borderPath = DrawingUtil.RoundedRect(borderRect, borderRadius))
            using (Pen borderPen = new Pen(borderColor, penWidth))
            {
                e.Graphics.DrawPath(borderPen, borderPath);
            }
        }
    }

    internal sealed class OverlayApplication : ApplicationContext
    {
        private const int CompletionDisplayMs = 4500;
        private const int MaxCompletionQueue = 5;
        private const int AutoDisplayMs = 3500;
        private const int MaxAutoQueue = 8;

        private readonly List<ApprovalItem> items = new List<ApprovalItem>();
        private readonly List<CompletionNotice> completions = new List<CompletionNotice>();
        private readonly List<AutoNotice> autos = new List<AutoNotice>();
        private readonly System.Windows.Forms.Timer completionTimer;
        private readonly System.Windows.Forms.Timer autoTimer;
        private readonly OverlayForm form;
        private readonly Control marshal;
        private readonly StreamWriter writer;
        private readonly JavaScriptSerializer writerSerializer;
        private readonly int hostPid;
        private readonly int parentPid;
        private readonly object writeLock = new object();
        private bool exiting;
        private bool showingCompletion;
        private bool showingAuto;
        private DateTime lastReminderActivation = DateTime.MinValue;

        public OverlayApplication(int hostPid, int parentPid, StreamWriter writer)
        {
            this.hostPid = hostPid;
            this.parentPid = parentPid;
            this.writer = writer;
            writerSerializer = new JavaScriptSerializer();
            writerSerializer.MaxJsonLength = 16 * 1024 * 1024;

            marshal = new Control();
            IntPtr unused = marshal.Handle;

            form = new OverlayForm(this);

            completionTimer = new System.Windows.Forms.Timer();
            completionTimer.Interval = CompletionDisplayMs;
            completionTimer.Tick += delegate { OnCompletionTimeout(); };
            autoTimer = new System.Windows.Forms.Timer();
            autoTimer.Interval = AutoDisplayMs;
            autoTimer.Tick += delegate { OnAutoTimeout(); };

            Send(new Dictionary<string, object>
            {
                { "type", "ready" },
                { "hostPid", hostPid },
                { "parentPid", parentPid },
                { "pid", Process.GetCurrentProcess().Id }
            });
        }

        public void StartReader(StreamReader reader)
        {
            Thread thread = new Thread(delegate()
            {
                JavaScriptSerializer serializer = new JavaScriptSerializer();
                serializer.MaxJsonLength = 16 * 1024 * 1024;
                try
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        if (line.Length == 0) continue;
                        Dictionary<string, object> message;
                        try
                        {
                            message = serializer.DeserializeObject(line) as Dictionary<string, object>;
                        }
                        catch
                        {
                            message = null;
                        }
                        if (message == null) continue;
                        Dictionary<string, object> local = message;
                        try
                        {
                            marshal.BeginInvoke((Action)delegate { HandleMessage(local); });
                        }
                        catch
                        {
                            break;
                        }
                    }
                }
                catch
                {
                }
                try
                {
                    marshal.BeginInvoke((Action)delegate { Shutdown(); });
                }
                catch
                {
                }
            });
            thread.IsBackground = true;
            thread.Name = "dsh-approval-overlay-stdin";
            thread.Start();
        }

        public void LogException(Exception exception)
        {
            if (exception == null) return;
            Send(new Dictionary<string, object>
            {
                { "type", "log" },
                { "message", exception.ToString() }
            });
        }

        public void AnswerCurrent(string decision)
        {
            if (items.Count == 0) return;
            if (IsReminderItem(items[0])) return;
            if (!form.ButtonsEnabled) return;
            ApprovalItem item = items[0];
            form.SetButtonsEnabled(false);
            Send(new Dictionary<string, object>
            {
                { "type", "answer" },
                { "id", item.Id },
                { "decision", decision }
            });
            items.RemoveAt(0);
            UpdateDisplay();
        }

        public void ActivateCurrentReminder()
        {
            if ((DateTime.UtcNow - lastReminderActivation).TotalMilliseconds < 600) return;
            if (items.Count == 0) return;
            ApprovalItem item = items[0];
            if (!IsReminderItem(item)) return;
            lastReminderActivation = DateTime.UtcNow;
            items.RemoveAt(0);
            Native.ActivateDshWindow(hostPid, parentPid);
            Send(new Dictionary<string, object>
            {
                { "type", "view" },
                { "id", item.Id },
                { "kind", item.Kind },
                { "requestId", item.RequestId },
                { "sessionId", item.SessionId },
                { "callId", item.CallId }
            });
            UpdateDisplay();
        }

        private static bool IsReminderItem(ApprovalItem item)
        {
            return item != null && (item.Kind == "prompt" || item.Kind == "approval-reminder");
        }

        private void HandleMessage(Dictionary<string, object> message)
        {
            if (exiting) return;
            string type = GetString(message, "type");
            switch (type)
            {
                case "add":
                    AddItem(message);
                    break;
                case "cancel":
                    CancelItem(GetString(message, "id"));
                    break;
                case "focus":
                    HandleFocus(message);
                    break;
                case "complete":
                    AddCompletion(message);
                    break;
                case "remind":
                    AddReminder(message);
                    break;
                case "auto":
                    AddAuto(message);
                    break;
                case "shutdown":
                    Shutdown();
                    break;
            }
        }

        private void HandleFocus(Dictionary<string, object> message)
        {
            uint foregroundPid = 0;
            string foregroundName = "";
            IntPtr foreground = Native.GetForegroundWindow();
            if (foreground != IntPtr.Zero)
            {
                Native.GetWindowThreadProcessId(foreground, out foregroundPid);
                if (foregroundPid != 0)
                {
                    try
                    {
                        Process process = Process.GetProcessById((int)foregroundPid);
                        foregroundName = process.ProcessName;
                    }
                    catch
                    {
                    }
                }
            }
            bool dshForeground = false;
            if (foregroundPid != 0)
            {
                if (hostPid != 0 && foregroundPid == (uint)hostPid) dshForeground = true;
                if (parentPid != 0 && foregroundPid == (uint)parentPid) dshForeground = true;
            }
            Send(new Dictionary<string, object>
            {
                { "type", "focus" },
                { "qid", GetString(message, "qid") },
                { "dshForeground", dshForeground },
                { "foregroundPid", (long)foregroundPid },
                { "foregroundName", foregroundName }
            });
        }

        private void AddItem(Dictionary<string, object> message)
        {
            string id = GetString(message, "id");
            if (id.Length == 0) return;
            for (int index = 0; index < items.Count; index++)
            {
                if (items[index].Id == id) return;
            }
            ApprovalItem item = new ApprovalItem();
            item.Id = id;
            item.Tool = GetString(message, "tool");
            if (item.Tool.Length == 0) item.Tool = "unknown";
            item.Reason = GetString(message, "reason");
            item.Arguments = GetString(message, "arguments");
            item.Subagent = GetBool(message, "subagent");
            item.SessionPath = GetString(message, "sessionPath");
            item.SessionLabel = GetString(message, "sessionLabel");
            item.Kind = "approval";

            bool wasEmpty = items.Count == 0;
            items.Add(item);

            if (wasEmpty)
            {
                UpdateDisplay();
            }
            else if (!showingCompletion)
            {
                form.UpdateQueueCount(items.Count);
            }
        }

        private void AddReminder(Dictionary<string, object> message)
        {
            string id = GetString(message, "id");
            if (id.Length == 0) return;
            for (int index = 0; index < items.Count; index++)
            {
                if (items[index].Id == id) return;
            }
            ApprovalItem item = new ApprovalItem();
            item.Id = id;
            item.Kind = GetString(message, "kind");
            if (item.Kind != "approval-reminder") item.Kind = "prompt";
            item.Status = GetString(message, "status");
            if (item.Status.Length == 0) item.Status = item.Kind == "approval-reminder" ? "等待审批" : "等待确认";
            item.Tool = GetString(message, "tool");
            item.Reason = GetString(message, "reason");
            item.Subagent = GetBool(message, "subagent");
            item.SessionPath = GetString(message, "sessionPath");
            item.SessionLabel = GetString(message, "sessionLabel");
            item.RequestId = GetString(message, "requestId");
            item.SessionId = GetString(message, "sessionId");
            item.CallId = GetString(message, "callId");
            item.Silent = GetBool(message, "silent");

            bool wasEmpty = items.Count == 0;
            items.Add(item);
            if (wasEmpty) UpdateDisplay();
            else if (!showingCompletion && !showingAuto) form.UpdateQueueCount(items.Count);
        }

        private void AddAuto(Dictionary<string, object> message)
        {
            string id = GetString(message, "id");
            if (id.Length == 0) return;
            AutoNotice notice = new AutoNotice();
            notice.Id = id;
            notice.Mode = GetString(message, "mode");
            notice.Tool = GetString(message, "tool");
            notice.Reason = GetString(message, "reason");
            notice.Summary = GetString(message, "summary");
            notice.Subagent = GetBool(message, "subagent");
            notice.SessionLabel = GetString(message, "sessionLabel");
            notice.SessionPath = GetString(message, "sessionPath");
            while (autos.Count >= MaxAutoQueue) autos.RemoveAt(0);
            autos.Add(notice);
            if (items.Count == 0 && !showingCompletion && !showingAuto) UpdateDisplay();
        }

        private void CancelItem(string id)
        {
            if (id.Length == 0 || items.Count == 0) return;
            int index = -1;
            for (int i = 0; i < items.Count; i++)
            {
                if (items[i].Id == id)
                {
                    index = i;
                    break;
                }
            }
            if (index < 0) return;
            items.RemoveAt(index);
            if (index == 0)
            {
                UpdateDisplay();
            }
            else if (!showingCompletion)
            {
                form.UpdateQueueCount(items.Count);
            }
        }

        private void AddCompletion(Dictionary<string, object> message)
        {
            string id = GetString(message, "id");
            if (id.Length == 0) return;
            CompletionNotice notice = new CompletionNotice();
            notice.Id = id;
            notice.Title = GetString(message, "title");
            notice.SessionLabel = GetString(message, "sessionLabel");
            notice.SessionPath = GetString(message, "sessionPath");
            notice.Status = GetString(message, "status");
            notice.Summary = GetString(message, "summary");
            while (completions.Count >= MaxCompletionQueue) completions.RemoveAt(0);
            completions.Add(notice);
            if (items.Count == 0 && !showingCompletion) UpdateDisplay();
        }

        private void OnCompletionTimeout()
        {
            if (exiting || !showingCompletion) return;
            showingCompletion = false;
            UpdateDisplay();
        }

        private void OnAutoTimeout()
        {
            if (exiting || !showingAuto) return;
            showingAuto = false;
            UpdateDisplay();
        }

        private void ShowNextCompletion()
        {
            if (completions.Count == 0)
            {
                UpdateDisplay();
                return;
            }
            autoTimer.Stop();
            showingAuto = false;
            CompletionNotice notice = completions[0];
            completions.RemoveAt(0);
            showingCompletion = true;
            form.PresentCompletion(notice);
            completionTimer.Stop();
            completionTimer.Interval = CompletionDisplayMs;
            completionTimer.Start();
        }

        private void ShowNextAuto()
        {
            if (autos.Count == 0)
            {
                form.Hide();
                return;
            }
            AutoNotice notice = autos[0];
            autos.RemoveAt(0);
            showingAuto = true;
            form.PresentAuto(notice);
            autoTimer.Stop();
            autoTimer.Interval = AutoDisplayMs;
            autoTimer.Start();
        }

        private void UpdateDisplay()
        {
            if (exiting) return;
            if (items.Count > 0)
            {
                completionTimer.Stop();
                autoTimer.Stop();
                showingCompletion = false;
                showingAuto = false;
                if (IsReminderItem(items[0])) form.PresentReminder(items[0], items.Count);
                else form.Present(items[0], items.Count);
                return;
            }
            if (showingCompletion) return;
            if (completions.Count > 0)
            {
                autoTimer.Stop();
                showingAuto = false;
                ShowNextCompletion();
                return;
            }
            if (showingAuto) return;
            if (autos.Count > 0)
            {
                ShowNextAuto();
                return;
            }
            form.Hide();
        }

        private void Shutdown()
        {
            if (exiting) return;
            exiting = true;
            try
            {
                completionTimer.Stop();
                completionTimer.Dispose();
                autoTimer.Stop();
                autoTimer.Dispose();
            }
            catch
            {
            }
            try
            {
                form.AllowClose = true;
                form.Close();
                form.Dispose();
            }
            catch
            {
            }
            try
            {
                marshal.Dispose();
            }
            catch
            {
            }
            ExitThread();
        }

        private void Send(Dictionary<string, object> message)
        {
            try
            {
                string line = writerSerializer.Serialize(message);
                lock (writeLock)
                {
                    writer.WriteLine(line);
                    writer.Flush();
                }
            }
            catch
            {
            }
        }

        private static string GetString(Dictionary<string, object> message, string key)
        {
            object value;
            if (message == null || !message.TryGetValue(key, out value) || value == null) return "";
            string text = value as string;
            if (text != null) return text;
            return Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture) ?? "";
        }

        private static bool GetBool(Dictionary<string, object> message, string key)
        {
            object value;
            if (message == null || !message.TryGetValue(key, out value)) return false;
            if (value is bool) return (bool)value;
            return false;
        }


    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                Native.SetProcessDPIAware();
            }
            catch
            {
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);

            int hostPid = 0;
            int parentPid = 0;
            for (int i = 0; i + 1 < args.Length; i++)
            {
                if (args[i] == "--host-pid") int.TryParse(args[i + 1], out hostPid);
                else if (args[i] == "--parent-pid") int.TryParse(args[i + 1], out parentPid);
            }

            StreamReader reader;
            StreamWriter writer;
            try
            {
                reader = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
                writer = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
                writer.AutoFlush = true;
            }
            catch
            {
                return;
            }

            OverlayApplication application = null;
            try
            {
                application = new OverlayApplication(hostPid, parentPid, writer);
                OverlayApplication captured = application;
                Application.ThreadException += delegate(object sender, ThreadExceptionEventArgs e)
                {
                    captured.LogException(e.Exception);
                };
                application.StartReader(reader);
                Application.Run(application);
            }
            catch (Exception exception)
            {
                if (application != null)
                {
                    application.LogException(exception);
                }
                else
                {
                    try
                    {
                        JavaScriptSerializer serializer = new JavaScriptSerializer();
                        writer.WriteLine(serializer.Serialize(new Dictionary<string, object>
                        {
                            { "type", "log" },
                            { "message", "helper startup failed: " + exception.ToString() }
                        }));
                        writer.Flush();
                    }
                    catch
                    {
                    }
                }
            }
        }
    }
}
