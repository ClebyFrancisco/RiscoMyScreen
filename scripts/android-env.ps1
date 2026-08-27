# Ambiente Android para esta sessão do PowerShell.
# Uso:  . .\scripts\android-env.ps1

$msJdk17 = Get-ChildItem "C:\Program Files\Microsoft" -Directory -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -like "jdk-17*" } |
  Select-Object -First 1
$jdk17 = Get-ChildItem "C:\Program Files\Eclipse Adoptium" -Directory -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -like "jdk-17*" } |
  Select-Object -First 1

if ($msJdk17) {
  $env:JAVA_HOME = $msJdk17.FullName
} elseif ($jdk17) {
  $env:JAVA_HOME = $jdk17.FullName
} else {
  Write-Warning "JDK 17 não encontrado. Instale o Microsoft OpenJDK 17. O JBR 25 do Android Studio quebra o CMake/NDK."
  $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
}

$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:GRADLE_USER_HOME = "C:\gradle-cache"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
$env:NODE_ENV = "production"

Write-Host "JAVA_HOME=$env:JAVA_HOME"
Write-Host "GRADLE_USER_HOME=$env:GRADLE_USER_HOME"
Write-Host "ANDROID_HOME=$env:ANDROID_HOME"
& java -version
Write-Host "ANDROID_HOME=$env:ANDROID_HOME"
