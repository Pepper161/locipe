## Temporary fix for Prisma .env loading issue
##
## Prisma v7 is not recognizing DATABASE_URL from .env file
## This script loads it manually and runs prisma generate

# Read DATABASE_URL from .env file
$envContent = Get-Content -Path .env -Raw

# Parse DATABASE_URL (remove quotes)
if ($envContent -match 'DATABASE_URL="?([^"\r\n]+)"?') {
    $DatabaseUrl = $Matches[1]
    Write-Host "Found DATABASE_URL in .env"
    Write-Host "Database: $($DatabaseUrl.Substring(0, 30))..."
    
    # Set environment variable and run prisma generate
    $env:DATABASE_URL = $DatabaseUrl
    
    Write-Host "`nRunning: npx prisma generate"
    npx prisma generate
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "`nSuccess! Prisma client generated."
    }
    else {
        Write-Host "`nError: Prisma generate failed with exit code $LASTEXITCODE"
        exit 1
    }
}
else {
    Write-Host "ERROR: DATABASE_URL not found in .env file"
    exit 1
}
