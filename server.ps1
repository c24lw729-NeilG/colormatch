param(
    [int]$Port = 3080
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PublicDir = Join-Path $RootDir "public"
$DataDir = Join-Path $RootDir "data"
$DbPath = Join-Path $DataDir "db.json"

if (-not (Test-Path $DataDir)) {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}

function Get-DefaultDb {
    return [ordered]@{
        settings   = [ordered]@{
            shareBaseUrl = ""
            studioName   = "ColorMatch Studio 調色挑戰"
        }
        challenges = @()
        attempts   = @()
    }
}

function Read-Db {
    if (-not (Test-Path $DbPath)) {
        $def = Get-DefaultDb
        Write-Db $def
        return $def
    }
    try {
        $raw = [System.IO.File]::ReadAllText($DbPath, [System.Text.Encoding]::UTF8)
        $obj = $raw | ConvertFrom-Json
        $challenges = @()
        if ($null -ne $obj.challenges) {
            foreach ($c in $obj.challenges) { $challenges += $c }
        }
        $attempts = @()
        if ($null -ne $obj.attempts) {
            foreach ($a in $obj.attempts) { $attempts += $a }
        }
        $settings = [ordered]@{
            shareBaseUrl = if ($null -ne $obj.settings -and $null -ne $obj.settings.shareBaseUrl) { [string]$obj.settings.shareBaseUrl } else { "" }
            studioName   = if ($null -ne $obj.settings -and $null -ne $obj.settings.studioName) { [string]$obj.settings.studioName } else { "ColorMatch Studio 調色挑戰" }
        }
        return [ordered]@{
            settings   = $settings
            challenges = $challenges
            attempts   = $attempts
        }
    } catch {
        return Get-DefaultDb
    }
}

function Write-Db($db) {
    $json = $db | ConvertTo-Json -Depth 10
    $tmp = "$DbPath.tmp"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($tmp, $json, $utf8NoBom)
    Move-Item -Path $tmp -Destination $DbPath -Force
}

function Get-LanIps {
    $ips = @()
    try {
        $addrs = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName())
        foreach ($a in $addrs) {
            if ($a.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork) {
                $s = $a.IPAddressToString
                if (-not $s.StartsWith("127.") -and -not $s.StartsWith("169.254.")) {
                    $ips += $s
                }
            }
        }
    } catch {}
    return $ips
}

function New-ShortId {
    $chars = "abcdefghjkmnpqrstuvwxyz23456789"
    $rng = New-Object System.Random
    $id = ""
    for ($i = 0; $i -lt 6; $i++) {
        $id += $chars[$rng.Next(0, $chars.Length)]
    }
    return $id
}

function Normalize-Hex([string]$hex) {
    if ([string]::IsNullOrWhiteSpace($hex)) { return $null }
    $h = $hex.Trim().ToUpperInvariant()
    if (-not $h.StartsWith("#")) { $h = "#" + $h }
    if ($h -match '^#([0-9A-F]{3})$') {
        $c1 = $Matches[1][0]; $c2 = $Matches[1][1]; $c3 = $Matches[1][2]
        return "#$c1$c1$c2$c2$c3$c3"
    }
    if ($h -match '^#[0-9A-F]{6}$') {
        return $h
    }
    return $null
}

function Get-MimeType([string]$path) {
    $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
    switch ($ext) {
        ".html" { return "text/html; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".json" { return "application/json; charset=utf-8" }
        ".svg"  { return "image/svg+xml" }
        ".png"  { return "image/png" }
        ".ico"  { return "image/x-icon" }
        default { return "application/octet-stream" }
    }
}

function Get-StatusText([int]$code) {
    switch ($code) {
        200 { return "OK" }
        201 { return "Created" }
        204 { return "No Content" }
        400 { return "Bad Request" }
        404 { return "Not Found" }
        500 { return "Internal Server Error" }
        default { return "OK" }
    }
}

function Send-RawResponse($stream, [int]$statusCode, [string]$contentType, [byte[]]$bodyBytes, [string]$cacheControl) {
    if ($null -eq $bodyBytes) { $bodyBytes = [byte[]]@() }
    $statusText = Get-StatusText $statusCode
    $hdr = "HTTP/1.1 $statusCode $statusText`r`n" +
           "Content-Type: $contentType`r`n" +
           "Content-Length: $($bodyBytes.Length)`r`n" +
           "Cache-Control: $cacheControl`r`n" +
           "Access-Control-Allow-Origin: *`r`n" +
           "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`r`n" +
           "Access-Control-Allow-Headers: Content-Type`r`n" +
           "Connection: close`r`n`r`n"
    $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
    $stream.Write($hdrBytes, 0, $hdrBytes.Length)
    if ($bodyBytes.Length -gt 0) {
        $stream.Write($bodyBytes, 0, $bodyBytes.Length)
    }
    $stream.Flush()
}

function Send-Json($stream, [int]$statusCode, $data) {
    $json = $data | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    Send-RawResponse $stream $statusCode "application/json; charset=utf-8" $bytes "no-store"
}

function Send-File($stream, [string]$filePath) {
    if (-not (Test-Path $filePath -PathType Leaf)) {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
        Send-RawResponse $stream 404 "text/plain; charset=utf-8" $bytes "no-store"
        return
    }
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    Send-RawResponse $stream 200 (Get-MimeType $filePath) $bytes "no-cache"
}

function Parse-QueryString([string]$qs) {
    $map = @{}
    if ([string]::IsNullOrEmpty($qs)) { return $map }
    foreach ($pair in ($qs -split '&')) {
        if ([string]::IsNullOrEmpty($pair)) { continue }
        $kv = $pair -split '=', 2
        $k = [System.Uri]::UnescapeDataString(($kv[0] -replace '\+', ' '))
        $v = if ($kv.Length -gt 1) { [System.Uri]::UnescapeDataString(($kv[1] -replace '\+', ' ')) } else { "" }
        $map[$k] = $v
    }
    return $map
}

function Read-HttpRequest($stream) {
    $ms = New-Object System.IO.MemoryStream
    $buf = New-Object byte[] 4096
    $headerEnd = -1

    while ($headerEnd -lt 0) {
        $read = $stream.Read($buf, 0, $buf.Length)
        if ($read -le 0) { return $null }
        $ms.Write($buf, 0, $read)
        $arr = $ms.ToArray()
        for ($i = 0; $i -le $arr.Length - 4; $i++) {
            if ($arr[$i] -eq 13 -and $arr[$i+1] -eq 10 -and $arr[$i+2] -eq 13 -and $arr[$i+3] -eq 10) {
                $headerEnd = $i + 4
                break
            }
        }
        if ($arr.Length -gt 65536) { return $null }
    }

    $allBytes = $ms.ToArray()
    $headerStr = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEnd)
    $lines = $headerStr -split "`r`n"
    if ($lines.Length -lt 1) { return $null }
    $reqParts = $lines[0] -split ' '
    if ($reqParts.Length -lt 2) { return $null }

    $method = $reqParts[0].ToUpperInvariant()
    $rawUrl = $reqParts[1]
    $headers = @{}
    for ($i = 1; $i -lt $lines.Length; $i++) {
        if ([string]::IsNullOrWhiteSpace($lines[$i])) { continue }
        $idx = $lines[$i].IndexOf(':')
        if ($idx -gt 0) {
            $hk = $lines[$i].Substring(0, $idx).Trim().ToLowerInvariant()
            $hv = $lines[$i].Substring($idx + 1).Trim()
            $headers[$hk] = $hv
        }
    }

    $contentLen = 0
    if ($headers.ContainsKey("content-length")) {
        [int]::TryParse($headers["content-length"], [ref]$contentLen) | Out-Null
    }

    $bodyMs = New-Object System.IO.MemoryStream
    $alreadyBody = $allBytes.Length - $headerEnd
    if ($alreadyBody -gt 0) {
        $bodyMs.Write($allBytes, $headerEnd, $alreadyBody)
    }
    while ($bodyMs.Length -lt $contentLen) {
        $need = [math]::Min($buf.Length, $contentLen - [int]$bodyMs.Length)
        $read = $stream.Read($buf, 0, $need)
        if ($read -le 0) { break }
        $bodyMs.Write($buf, 0, $read)
    }

    $bodyText = ""
    if ($bodyMs.Length -gt 0) {
        $bodyText = [System.Text.Encoding]::UTF8.GetString($bodyMs.ToArray())
    }

    $pathPart = $rawUrl
    $qsPart = ""
    $qIdx = $rawUrl.IndexOf('?')
    if ($qIdx -ge 0) {
        $pathPart = $rawUrl.Substring(0, $qIdx)
        $qsPart = $rawUrl.Substring($qIdx + 1)
    }
    $pathPart = [System.Uri]::UnescapeDataString($pathPart)

    return @{
        Method   = $method
        Path     = $pathPart
        Query    = (Parse-QueryString $qsPart)
        Headers  = $headers
        BodyText = $bodyText
    }
}

function Enrich-Challenge($ch, $allAttempts) {
    $chAttempts = @($allAttempts | Where-Object { $_.challengeId -eq $ch.id })
    $best = 0
    $avg = 0
    if ($chAttempts.Count -gt 0) {
        $scores = @($chAttempts | ForEach-Object { [double]$_.accuracy })
        $best = [math]::Round(($scores | Measure-Object -Maximum).Maximum, 1)
        $avg = [math]::Round(($scores | Measure-Object -Average).Average, 1)
    }
    return [ordered]@{
        id              = $ch.id
        hex             = $ch.hex
        name            = $ch.name
        description     = if ($null -ne $ch.description) { $ch.description } else { "" }
        showHexToPlayer = [bool]$ch.showHexToPlayer
        palettePreset   = if ($null -ne $ch.palettePreset) { $ch.palettePreset } else { "standard" }
        customPalette   = if ($null -ne $ch.customPalette) { @($ch.customPalette) } else { @() }
        maxUnits        = if ($null -ne $ch.maxUnits -and [int]$ch.maxUnits -gt 0) { [int]$ch.maxUnits } else { 10 }
        active          = [bool]$ch.active
        createdAt       = $ch.createdAt
        updatedAt       = $ch.updatedAt
        attemptCount    = $chAttempts.Count
        bestScore       = $best
        avgScore        = $avg
    }
}

$lanBound = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
    $tcp.Start()
    $lanBound = $true
} catch {
    $tcp = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
    $tcp.Start()
    $lanBound = $false
}

$lanIps = Get-LanIps
Write-Host "=========================================="
Write-Host "  ColorMatch Studio Server Running"
Write-Host "  Player : http://localhost:$Port/"
Write-Host "  Admin  : http://localhost:$Port/admin"
if ($lanBound -and $lanIps.Count -gt 0) {
    foreach ($ip in $lanIps) {
        Write-Host "  LAN    : http://${ip}:$Port/admin"
    }
}
Write-Host "=========================================="

try {
    while ($true) {
        $client = $tcp.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 5000
            $client.SendTimeout = 5000
            $stream = $client.GetStream()
            $req = Read-HttpRequest $stream
            if ($null -eq $req) { continue }

            $method = $req.Method
            $path = $req.Path

            if ($method -eq "OPTIONS") {
                Send-RawResponse $stream 204 "text/plain" ([byte[]]@()) "no-store"
                continue
            }

            if ($path -eq "/api/info" -and $method -eq "GET") {
                $db = Read-Db
                Send-Json $stream 200 ([ordered]@{
                    ok       = $true
                    port     = $Port
                    lanBound = $lanBound
                    lanIps   = @(Get-LanIps)
                    settings = $db.settings
                })
                continue
            }

            if ($path -eq "/api/settings" -and $method -eq "PUT") {
                $body = if ($req.BodyText) { $req.BodyText | ConvertFrom-Json } else { $null }
                $db = Read-Db
                if ($null -ne $body.shareBaseUrl) {
                    $db.settings.shareBaseUrl = ([string]$body.shareBaseUrl).Trim().TrimEnd('/')
                }
                if ($null -ne $body.studioName -and -not [string]::IsNullOrWhiteSpace($body.studioName)) {
                    $db.settings.studioName = ([string]$body.studioName).Trim()
                }
                Write-Db $db
                Send-Json $stream 200 ([ordered]@{ ok = $true; settings = $db.settings })
                continue
            }

            if ($path -eq "/api/challenges" -and $method -eq "GET") {
                $db = Read-Db
                $onlyActive = $req.Query["active"] -eq "1"
                $list = @()
                foreach ($ch in $db.challenges) {
                    if ($onlyActive -and -not [bool]$ch.active) { continue }
                    $list += (Enrich-Challenge $ch $db.attempts)
                }
                Send-Json $stream 200 ([ordered]@{ ok = $true; challenges = @($list) })
                continue
            }

            if ($path -eq "/api/challenges" -and $method -eq "POST") {
                $body = if ($req.BodyText) { $req.BodyText | ConvertFrom-Json } else { $null }
                $hex = Normalize-Hex ([string]$body.hex)
                if ($null -eq $hex) {
                    Send-Json $stream 400 ([ordered]@{ ok = $false; error = "請輸入正確的 6 碼 HEX 色號（例如 #889BC9）" })
                    continue
                }
                $db = Read-Db
                $id = New-ShortId
                while (@($db.challenges | Where-Object { $_.id -eq $id }).Count -gt 0) {
                    $id = New-ShortId
                }
                $now = (Get-Date).ToUniversalTime().ToString("o")
                $name = if ($null -ne $body.name -and -not [string]::IsNullOrWhiteSpace($body.name)) { ([string]$body.name).Trim() } else { "挑戰色 $hex" }
                $desc = if ($null -ne $body.description) { ([string]$body.description).Trim() } else { "" }
                $preset = if ($null -ne $body.palettePreset -and -not [string]::IsNullOrWhiteSpace($body.palettePreset)) { ([string]$body.palettePreset).Trim() } else { "standard" }
                $customPal = @()
                if ($null -ne $body.customPalette) {
                    foreach ($p in $body.customPalette) {
                        $nh = Normalize-Hex ([string]$p)
                        if ($null -ne $nh) { $customPal += $nh }
                    }
                }
                $maxUnits = if ($null -ne $body.maxUnits -and [int]$body.maxUnits -ge 4 -and [int]$body.maxUnits -le 20) { [int]$body.maxUnits } else { 10 }
                $active = if ($null -ne $body.active) { [bool]$body.active } else { $true }
                $showHex = if ($null -ne $body.showHexToPlayer) { [bool]$body.showHexToPlayer } else { $false }

                $item = [ordered]@{
                    id              = $id
                    hex             = $hex
                    name            = $name
                    description     = $desc
                    showHexToPlayer = $showHex
                    palettePreset   = $preset
                    customPalette   = @($customPal)
                    maxUnits        = $maxUnits
                    active          = $active
                    createdAt       = $now
                    updatedAt       = $now
                }
                $db.challenges = @($item) + @($db.challenges)
                Write-Db $db
                Send-Json $stream 201 ([ordered]@{ ok = $true; challenge = (Enrich-Challenge $item $db.attempts) })
                continue
            }

            if ($path -match '^/api/challenges/([a-zA-Z0-9_-]+)/attempts$') {
                $cid = $Matches[1]
                $db = Read-Db
                $target = @($db.challenges | Where-Object { $_.id -eq $cid }) | Select-Object -First 1
                if ($null -eq $target) {
                    Send-Json $stream 404 ([ordered]@{ ok = $false; error = "找不到此挑戰色票" })
                    continue
                }
                if ($method -eq "GET") {
                    $atts = @($db.attempts | Where-Object { $_.challengeId -eq $cid } | Sort-Object -Property @{ Expression = { [double]$_.accuracy }; Descending = $true }, @{ Expression = { $_.createdAt }; Descending = $true })
                    Send-Json $stream 200 ([ordered]@{ ok = $true; attempts = @($atts) })
                    continue
                }
                if ($method -eq "POST") {
                    $body = if ($req.BodyText) { $req.BodyText | ConvertFrom-Json } else { $null }
                    $mixedHex = Normalize-Hex ([string]$body.mixedHex)
                    if ($null -eq $mixedHex) {
                        Send-Json $stream 400 ([ordered]@{ ok = $false; error = "無效的調色色號" })
                        continue
                    }
                    $rawName = if ($null -ne $body.playerName -and -not [string]::IsNullOrWhiteSpace($body.playerName)) { ([string]$body.playerName).Trim() } else { "匿名調色師" }
                    if ($rawName.Length -gt 24) { $rawName = $rawName.Substring(0, 24) }
                    $acc = [math]::Round([math]::Max(0.0, [math]::Min(100.0, [double]$body.accuracy)), 1)
                    $dE = if ($null -ne $body.deltaE) { [math]::Round([double]$body.deltaE, 2) } else { 0 }
                    $recipe = if ($null -ne $body.recipe) { @($body.recipe) } else { @() }
                    $att = [ordered]@{
                        id          = New-ShortId
                        challengeId = $cid
                        playerName  = $rawName
                        mixedHex    = $mixedHex
                        accuracy    = $acc
                        deltaE      = $dE
                        recipe      = $recipe
                        createdAt   = (Get-Date).ToUniversalTime().ToString("o")
                    }
                    $db.attempts = @($att) + @($db.attempts)
                    Write-Db $db
                    $board = @($db.attempts | Where-Object { $_.challengeId -eq $cid } | Sort-Object -Property @{ Expression = { [double]$_.accuracy }; Descending = $true } | Select-Object -First 15)
                    Send-Json $stream 201 ([ordered]@{ ok = $true; attempt = $att; leaderboard = @($board) })
                    continue
                }
            }

            if ($path -match '^/api/challenges/([a-zA-Z0-9_-]+)$') {
                $cid = $Matches[1]
                $db = Read-Db
                $idx = -1
                for ($i = 0; $i -lt $db.challenges.Count; $i++) {
                    if ($db.challenges[$i].id -eq $cid) { $idx = $i; break }
                }
                if ($idx -lt 0) {
                    Send-Json $stream 404 ([ordered]@{ ok = $false; error = "找不到此挑戰色票" })
                    continue
                }
                if ($method -eq "GET") {
                    $ch = Enrich-Challenge $db.challenges[$idx] $db.attempts
                    $board = @($db.attempts | Where-Object { $_.challengeId -eq $cid } | Sort-Object -Property @{ Expression = { [double]$_.accuracy }; Descending = $true } | Select-Object -First 20)
                    Send-Json $stream 200 ([ordered]@{ ok = $true; challenge = $ch; leaderboard = @($board) })
                    continue
                }
                if ($method -eq "PUT") {
                    $body = if ($req.BodyText) { $req.BodyText | ConvertFrom-Json } else { $null }
                    $cur = $db.challenges[$idx]
                    $hex = if ($null -ne $body.hex) { Normalize-Hex ([string]$body.hex) } else { $cur.hex }
                    if ($null -eq $hex) {
                        Send-Json $stream 400 ([ordered]@{ ok = $false; error = "請輸入正確的 6 碼 HEX 色號" })
                        continue
                    }
                    $customPal = @()
                    if ($null -ne $body.customPalette) {
                        foreach ($p in $body.customPalette) {
                            $nh = Normalize-Hex ([string]$p)
                            if ($null -ne $nh) { $customPal += $nh }
                        }
                    } elseif ($null -ne $cur.customPalette) {
                        $customPal = @($cur.customPalette)
                    }
                    $updated = [ordered]@{
                        id              = $cur.id
                        hex             = $hex
                        name            = if ($null -ne $body.name -and -not [string]::IsNullOrWhiteSpace($body.name)) { ([string]$body.name).Trim() } else { $cur.name }
                        description     = if ($null -ne $body.description) { ([string]$body.description).Trim() } else { $cur.description }
                        showHexToPlayer = if ($null -ne $body.showHexToPlayer) { [bool]$body.showHexToPlayer } else { [bool]$cur.showHexToPlayer }
                        palettePreset   = if ($null -ne $body.palettePreset) { ([string]$body.palettePreset).Trim() } else { $cur.palettePreset }
                        customPalette   = @($customPal)
                        maxUnits        = if ($null -ne $body.maxUnits -and [int]$body.maxUnits -ge 4 -and [int]$body.maxUnits -le 20) { [int]$body.maxUnits } else { [int]$cur.maxUnits }
                        active          = if ($null -ne $body.active) { [bool]$body.active } else { [bool]$cur.active }
                        createdAt       = $cur.createdAt
                        updatedAt       = (Get-Date).ToUniversalTime().ToString("o")
                    }
                    $newList = @()
                    for ($i = 0; $i -lt $db.challenges.Count; $i++) {
                        if ($i -eq $idx) { $newList += $updated } else { $newList += $db.challenges[$i] }
                    }
                    $db.challenges = $newList
                    Write-Db $db
                    Send-Json $stream 200 ([ordered]@{ ok = $true; challenge = (Enrich-Challenge $updated $db.attempts) })
                    continue
                }
                if ($method -eq "DELETE") {
                    $db.challenges = @($db.challenges | Where-Object { $_.id -ne $cid })
                    $db.attempts = @($db.attempts | Where-Object { $_.challengeId -ne $cid })
                    Write-Db $db
                    Send-Json $stream 200 ([ordered]@{ ok = $true })
                    continue
                }
            }

            # Static files
            $relPath = $path.TrimStart('/')
            if ($relPath -eq "" -or $relPath -eq "play" -or $relPath -eq "play/") {
                $relPath = "index.html"
            } elseif ($relPath -eq "admin" -or $relPath -eq "admin/") {
                $relPath = "admin.html"
            }
            $safeRel = $relPath -replace '\.\.', ''
            $fullPath = Join-Path $PublicDir ($safeRel -replace '/', '\')
            Send-File $stream $fullPath
        } catch {
            try {
                Send-Json $stream 500 ([ordered]@{ ok = $false; error = $_.Exception.Message })
            } catch {}
        } finally {
            try { $client.Close() } catch {}
        }
    }
} finally {
    $tcp.Stop()
}
