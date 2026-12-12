param([Parameter(Mandatory)][string]$OrganizerDirectory)

$ErrorActionPreference = 'Stop'
$organizer = (Resolve-Path -LiteralPath $OrganizerDirectory).Path
$compose = Join-Path $organizer 'docker-compose.yml'
$query = Get-Content -Raw -Encoding UTF8 -LiteralPath 'server/travel/organizer.sql'
if (!(Test-Path -LiteralPath $compose -PathType Leaf)) { throw 'Organizer Compose file missing.' }

$mysql = 'MYSQL_PWD=$MYSQL_PASSWORD exec mysql --user=$MYSQL_USER --database=$MYSQL_DATABASE --default-character-set=utf8mb4 --batch --raw --skip-column-names'
$previousEncoding = [Console]::OutputEncoding
try {
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $result = ($query | docker compose --project-directory $organizer -f $compose exec -T mysql sh -c $mysql) -join [Environment]::NewLine
    if ($LASTEXITCODE -ne 0) { throw 'The read-only organizer query failed.' }
} finally {
    [Console]::OutputEncoding = $previousEncoding
}

$catalogue = $result | ConvertFrom-Json
if ($catalogue.source -ne 'cohabs-mock-mysql' -or @($catalogue.houses).Count -ne 24 -or
    @($catalogue.houses.houseId | Sort-Object -Unique).Count -ne 24 -or @($catalogue.residents).Count -lt 3) {
    throw 'Expected 24 unique houses and at least three eligible synthetic lease assignments.'
}

$directory = Join-Path (Get-Location).Path '.local/travel'
$null = New-Item -ItemType Directory -Force -Path $directory
[IO.File]::WriteAllText((Join-Path $directory 'organizer.json'), $result, [Text.UTF8Encoding]::new($false))
"Imported $(@($catalogue.houses).Count) houses and $(@($catalogue.residents).Count) synthetic assignments from read-only MySQL."
