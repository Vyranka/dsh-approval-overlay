using System;

namespace DshApprovalOverlay
{
    internal static class HeaderLabelTests
    {
        private static int passed;
        private static int failed;

        private static void Check(string name, string tool, string sessionLabel, bool subagent, string expected)
        {
            string actual = OverlayForm.FormatHeaderLabel(tool, sessionLabel, subagent);
            if (actual == expected)
            {
                passed++;
                Console.WriteLine("PASS " + name);
            }
            else
            {
                failed++;
                Console.WriteLine("FAIL " + name + ": expected [" + expected + "] but got [" + actual + "]");
            }
        }

        public static int Main()
        {
            Check("tool and session", "pwsh", "插件制作", false, "pwsh·插件制作");
            Check("subagent suffix", "pwsh", "插件制作", true, "pwsh·插件制作·子代理");
            Check("no session label", "pwsh", "", false, "pwsh");
            Check("no session label subagent", "pwsh", "", true, "pwsh·子代理");
            Check("no tool", "", "插件制作", false, "插件制作");
            Check("empty", "", "", false, "");
            Check("long tool and session subagent", "plugin_manager", "dsh-approval-overlay", true, "plugin_manager·dsh-approval-overlay·子代理");
            Console.WriteLine("helper header tests: passed " + passed + ", failed " + failed);
            return failed == 0 ? 0 : 1;
        }
    }
}
