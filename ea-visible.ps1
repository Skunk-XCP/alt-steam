$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$app=Get-Process -Name EADesktop -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
if(!$app){exit 2}
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class EAWindow {
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr window,IntPtr dc,uint flags);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window,out RECT rect);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    public struct RECT { public int left,top,right,bottom; }
}
'@
[void][EAWindow]::SetProcessDPIAware()
$handle=$app.MainWindowHandle
$r=New-Object EAWindow+RECT
if([EAWindow]::IsIconic($handle) -or ![EAWindow]::GetClientRect($handle,[ref]$r) -or $r.right -lt 800 -or $r.bottom -lt 450){exit 3}
$bmp=[Drawing.Bitmap]::new($r.right,$r.bottom,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
$graphics=[Drawing.Graphics]::FromImage($bmp)
$dc=$graphics.GetHdc()
try {
    if($app.HasExited -or ![EAWindow]::PrintWindow($handle,$dc,3)){exit 4}
} finally {$graphics.ReleaseHdc($dc);$graphics.Dispose()}
if($env:ALT_EA_AREA -eq 'friends'){
    $width=[Math]::Min([int]($r.right*0.36),420)
    $region=[Drawing.Rectangle]::new(($r.right-$width),0,$width,$r.bottom)
} else {
    $region=[Drawing.Rectangle]::new([int]($r.right*0.12),0,[int]($r.right*0.735),$r.bottom)
}
$crop=$bmp.Clone($region,$bmp.PixelFormat)
$bmp.Dispose()
$stream=[IO.MemoryStream]::new()
$crop.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
$crop.Dispose()
$stream.Position=0
$random=[IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($stream)
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Read-Operation($operation,$type){
    $task=$asTask.MakeGenericMethod($type).Invoke($null,@($operation))
    $task.GetAwaiter().GetResult()
}
$decoderType=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$softwareType=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$resultType=[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$decoder=Read-Operation ($decoderType::CreateAsync($random)) $decoderType
$image=Read-Operation ($decoder.GetSoftwareBitmapAsync()) $softwareType
$ocr=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]::TryCreateFromUserProfileLanguages()
$result=Read-Operation ($ocr.RecognizeAsync($image)) $resultType
$rows=foreach($line in $result.Lines){
    $word=$line.Words | Select-Object -First 1
    $first=$word.BoundingRect | Select-Object -First 1
    @{text=$line.Text;x=[int]$first.X;y=[int]$first.Y;h=[int]$first.Height}
}
@{width=$region.Width;height=$region.Height;lines=@($rows)} | ConvertTo-Json -Depth 4 -Compress
