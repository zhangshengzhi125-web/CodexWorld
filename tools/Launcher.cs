using System;
using System.IO;
using System.Windows.Forms;
using System.Diagnostics;
using System.Text;
using System.Reflection;

[assembly: AssemblyTitle("Codex World")]
[assembly: AssemblyDescription("海边小屋 · 本机入口")]
[assembly: AssemblyVersion("1.1.1.0")]

internal static class Launcher {
    static string FindCodex(){
        string userBin = Environment.GetFolderPath(Environment.SpecialFolder.Windows) + @"\System32\WindowsPowerShell\v1.0\powershell.exe";
        // Desktop app updates change its versioned directory. Only query this app's registration.
        var query = new ProcessStartInfo(userBin, "-NoProfile -NonInteractive -Command \"(Get-AppxPackage -Name 'OpenAI.Codex' | Select-Object -First 1 -ExpandProperty InstallLocation)\"") {
            CreateNoWindow=true,UseShellExecute=false, RedirectStandardOutput=true, RedirectStandardError=true
        };
        try {
            using(var child=Process.Start(query)){
                if(!child.WaitForExit(12000)){child.Kill();return null;}
                var root=child.StandardOutput.ReadToEnd().Trim();
                if(!String.IsNullOrEmpty(root)){
                    var exe=Path.Combine(root,@"app\resources\codex.exe");
                    if(File.Exists(exe))return exe;
                }
            }
        } catch(Exception) { /* a separately installed Codex CLI may be on PATH */ }
        foreach(string dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')){
            if(!String.IsNullOrWhiteSpace(dir) && Path.IsPathRooted(dir)){
                var exe=Path.Combine(dir,"codex.exe");
                if(File.Exists(exe))return exe;
            }
        }
        return null;
    }
    [STAThread]
    static int Main(string[] args) {
        bool check=args.Length==1 && args[0]=="--check";
        try{
            var root=AppDomain.CurrentDomain.BaseDirectory;
            var server=Path.Combine(root,@"plugins\codex-world\server.mjs");
            if(!File.Exists(server))throw new FileNotFoundException("找不到小屋程序。请将整个文件夹解压到本机后再打开。");
            var node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"nodejs\node.exe");
            if(!File.Exists(node))throw new FileNotFoundException("请先在本机安装 Node.js 24 或更高版本。");
            var codex=FindCodex();
            if(check)return codex==null ? 3:0;
            var pi=new ProcessStartInfo(node,"\""+server+"\" --open"){
                WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true
            };
            if(codex!=null)pi.EnvironmentVariables["PATH"]=Path.GetDirectoryName(codex)+";"+pi.EnvironmentVariables["PATH"];
            using(var p=Process.Start(pi)){
                if(p.WaitForExit(2400) && p.ExitCode!=0)
                    throw new InvalidOperationException("本机小屋没有启动。请检查数据目录或本机端口 43873。");
            }
            return 0;
        }catch(Exception e){
            if(!check) MessageBox.Show(e.Message,"Codex World · 海边小屋",MessageBoxButtons.OK,MessageBoxIcon.Information);
            return 1;
        }
    }
}
