$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
# Vector paper boat at native Windows icon sizes.
function New-IconPlane([int]$Size) {
    $bmp = New-Object Drawing.Bitmap($Size,$Size)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode='AntiAlias'
    $g.ScaleTransform($Size/96.0,$Size/96.0)
    $shape=New-Object Drawing.Drawing2D.GraphicsPath
    $shape.AddArc(2,2,46,46,180,90)
    $shape.AddArc(48,2,46,46,270,90)
    $shape.AddArc(48,48,46,46,0,90)
    $shape.AddArc(2,48,46,46,90,90)
    $shape.CloseFigure()
    $colors=@('195C51','F5C280','FFF4DB','95CFC0','D5EDDA')
    $brushes=foreach ($c in $colors) {New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml('#'+$c))}
    $g.FillPath($brushes[0],$shape)
    $g.FillEllipse($brushes[1],58,16,20,20)
    function Add-IslandPolygon([int]$Index,[int[]]$Points){
        $list=for ($j=0;$j -lt $Points.Length;$j+=2) {New-Object Drawing.Point($Points[$j],$Points[$j+1])}
        $g.FillPolygon($brushes[$Index],[Drawing.Point[]]$list)
    }
    Add-IslandPolygon 2 @(11,44,35,48,48,16,61,48,85,44,66,69,31,69)
    Add-IslandPolygon 3 @(48,16,44,53,61,48)
    Add-IslandPolygon 4 @(11,44,44,53,66,69,32,60)
    $pen=New-Object Drawing.Pen($brushes[4],3.2)
    $g.DrawBezier($pen,21,76,36,72,45,82,74,75)
    $ms=New-Object IO.MemoryStream
    $bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
    $bytes=$ms.ToArray()
    $g.Dispose();$bmp.Dispose();$ms.Dispose();$shape.Dispose();$pen.Dispose()
    foreach($b in $brushes){$b.Dispose()}
    return ,$bytes
}
$sizes=@(16,32,48,64,128,256)
$planes=@{}
foreach ($size in $sizes) { $planes[$size]=New-IconPlane $size }
$fs=[IO.File]::Open((Join-Path $PSScriptRoot 'island.ico'),[IO.FileMode]::Create)
$bw=New-Object IO.BinaryWriter($fs)
try {
 $bw.Write([uint16]0);$bw.Write([uint16]1);$bw.Write([uint16]$sizes.Length)
 $p=6+16*$sizes.Length
 foreach ($size in $sizes) {
    $bw.Write([byte]($size%256));$bw.Write([byte]($size%256));$bw.Write([uint16]0)
    $bw.Write([uint16]1);$bw.Write([uint16]32)
    $bw.Write([int]$planes[$size].Length);$bw.Write([int]$p);$p+=$planes[$size].Length
 }
 foreach($size in $sizes){$bw.Write([byte[]]$planes[$size])}
}finally{$bw.Close();$fs.Close()}
