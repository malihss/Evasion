#!/bin/bash
set -eu
umask 077
project="$(cd "$(dirname "$0")" && pwd)"
version=17.12.0-beta.19

case "$(uname -s):$(uname -m)" in
    Darwin:arm64)
        platform=darwin-arm64
        digest='9JObUQ/ocZG31vGTi6dRppA98Y5SaYFs2xfyEtioMTs2V79aO+kb5l2U7ElnVNcmKr+/uXLzsVkAiNEwD81BMw=='
        ;;
    Darwin:x86_64)
        platform=darwin-x64
        digest='zHseOdcPUfHkbUfvqSzsblUZYucSdPGUxDLOHUX4yGVpyD5r4UcWceQNaRd66URZYjhPGguL2FBRLLIQbT4C2g=='
        ;;
    Linux:x86_64)
        platform=linux-x64
        digest='8N6O9R9fadbb8Fnab2DUwhjVr4zKck8+Z1kTuEKiMdPvlzySv1vVNZLCttsv3ErkIkDwvHq0eWBNi9kAmfrPcw=='
        ;;
    *) echo "Architecture non prise en charge."; exit 1 ;;
esac

if [ "$(uname -s)" = Darwin ]; then
    default_dir="$HOME/Library/Application Support/Evasion"
else
    default_dir="$HOME/.local/share/evasion"
fi
support="${EVASION_DATA_DIR:-$default_dir}"
mkdir -p "$support/logs"
chmod 700 "$support"
app_port="${EVASION_PORT:-8080}"
pg_port="${EVASION_PG_PORT:-55432}"
address="http://127.0.0.1:$app_port"
pg="$support/postgres-$version-$platform"
db="$support/database"
download=""
started=0
web_pid=""

cleanup() {
    if [ -n "$web_pid" ]; then
        kill "$web_pid" 2>/dev/null || true
        wait "$web_pid" 2>/dev/null || true
    fi
    if [ "$started" = 1 ]; then
        "$pg/native/bin/pg_ctl" -D "$db" -m fast -w stop >/dev/null 2>&1 || true
    fi
    if [ -n "$download" ]; then rm -rf "$download"; fi
}
trap cleanup EXIT
trap 'exit 0' INT TERM HUP

echo "ÉVASION · Démarrage local"
echo "Les données sont conservées dans $support"

# The precompiled C# server runs on the official ASP.NET Core runtime.
has_runtime() {
    "$1" --list-runtimes 2>/dev/null | grep -q '^Microsoft.AspNetCore.App 10\.'
}
dotnet_bin=""
if [ -x "$support/dotnet/dotnet" ] && has_runtime "$support/dotnet/dotnet"; then
    dotnet_bin="$support/dotnet/dotnet"
elif command -v dotnet >/dev/null 2>&1 && has_runtime "$(command -v dotnet)"; then
    dotnet_bin="$(command -v dotnet)"
elif [ -x /usr/local/share/dotnet/dotnet ] && has_runtime /usr/local/share/dotnet/dotnet; then
    dotnet_bin=/usr/local/share/dotnet/dotnet
else
    echo "Premier lancement : téléchargement du runtime ASP.NET Core 10..."
    download="$(mktemp -d "$support/.download.XXXXXX")"
    curl --fail --location --retry 2 --connect-timeout 20 https://dot.net/v1/dotnet-install.sh -o "$download/install.sh"
    /bin/bash "$download/install.sh" --channel 10.0 --runtime aspnetcore --install-dir "$support/dotnet" --no-path
    dotnet_bin="$support/dotnet/dotnet"
    rm -rf "$download"
    download=""
fi
if ! has_runtime "$dotnet_bin"; then echo "Le runtime ASP.NET Core 10 est introuvable."; exit 1; fi

# A dedicated PostgreSQL 17 distribution and database, independent of any
# PostgreSQL instance already installed on the computer.
if [ ! -x "$pg/native/bin/postgres" ] || [ ! -f "$pg/.ready" ]; then
    echo "Premier lancement : téléchargement de PostgreSQL 17..."
    download="$(mktemp -d "$support/.download.XXXXXX")"
    url="https://registry.npmjs.org/@embedded-postgres/$platform/-/$platform-$version.tgz"
    curl --fail --location --retry 2 --connect-timeout 20 "$url" -o "$download/postgres.tgz"
    actual="$(openssl dgst -sha512 -binary "$download/postgres.tgz" | openssl base64 -A)"
    if [ "$actual" != "$digest" ]; then echo "Vérification du téléchargement PostgreSQL échouée."; exit 1; fi
    tar -xzf "$download/postgres.tgz" -C "$download"
    # npm archives represent library symlinks using a manifest. Recreate
    # them with the Perl interpreter supplied by macOS, without Node.js.
    /usr/bin/perl -MJSON::PP -MFile::Spec -MFile::Basename -e '
      my $root = $ARGV[0];
      open my $file, "<", "$root/native/pg-symlinks.json" or die $!;
      local $/;
      my $links = decode_json(<$file>);
      for my $link (@$links) {
        my $source = File::Spec->catfile($root, $link->{source});
        my $target = File::Spec->catfile($root, $link->{target});
        next if -l $target || -e $target;
        my $relative = File::Spec->abs2rel($source, dirname($target));
        symlink($relative, $target) or die "Cannot create $target: $!";
      }
    ' "$download/package"
    touch "$download/package/.ready"
    if [ -e "$pg" ]; then echo "Installation PostgreSQL incomplète : $pg"; exit 1; fi
    mv "$download/package" "$pg"
    rm -rf "$download"
    download=""
fi
"$pg/native/bin/postgres" --version

# Random, persistent local credentials. Never reuse system database passwords.
for secret in db-password jwt-key demo-password; do
    if [ ! -s "$support/$secret" ]; then
        openssl rand -hex 32 > "$support/$secret"
    fi
done
db_password="$(cat "$support/db-password")"

if [ ! -s "$db/PG_VERSION" ]; then
    echo "Initialisation de la base de données ÉVASION..."
    "$pg/native/bin/initdb" -D "$db" -U evasion --encoding=UTF8 --locale=C \
        --auth-local=trust --auth-host=scram-sha-256 --pwfile="$support/db-password" > "$support/logs/database-init.log" 2>&1 || {
        cat "$support/logs/database-init.log"; exit 1;
    }
fi
if "$pg/native/bin/pg_ctl" -D "$db" status >/dev/null 2>&1; then
    echo "ÉVASION est déjà lancé, ou PostgreSQL fonctionne encore. Ferme la première fenêtre avant de relancer."
    exit 1
fi
if ! "$pg/native/bin/pg_ctl" -D "$db" -l "$support/logs/database.log" \
    -o "-c listen_addresses=127.0.0.1 -c port=$pg_port -c unix_socket_directories=''" -w start; then
    tail -30 "$support/logs/database.log"
    exit 1
fi
started=1

export ASPNETCORE_URLS="$address"
export ASPNETCORE_ENVIRONMENT=Production
export ConnectionStrings__Default="Host=127.0.0.1;Port=$pg_port;Database=wayfarer;Username=evasion;Password=$db_password"
export Jwt__Key="$(cat "$support/jwt-key")"
export Demo__Password="$(cat "$support/demo-password")"
# Optional flight provider key (Duffel). duffel_test_... = test airline; duffel_live_... = real airlines and fares, bookings simulated.
if [ -s "$support/duffel-token" ]; then
    export Duffel__AccessToken="$(tr -d '[:space:]' < "$support/duffel-token")"
    echo "Réservation de vols : Duffel connecté."
else
    echo "Réservation de vols : ajoute une clé Duffel dans \"$support/duffel-token\" pour l'activer."
fi
# Optional hotel provider key (Nuitée / LiteAPI). A production key gives real hotel rates; bookings stay demonstrations.
if [ -s "$support/liteapi-key" ]; then
    export LiteApi__ApiKey="$(tr -d '[:space:]' < "$support/liteapi-key")"
    echo "Hôtels : Nuitée connecté."
else
    echo "Hôtels : ajoute une clé Nuitée (LiteAPI) dans \"$support/liteapi-key\" pour les tarifs réels."
fi
# E-mails: an SMTP account in "smtp.env" (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM) sends them for real;
# without it, every e-mail is saved in the "outbox" folder.
if [ -s "$support/smtp.env" ]; then
    while IFS='=' read -r k v; do
        case "$k" in SMTP_HOST) export Smtp__Host="$v";; SMTP_PORT) export Smtp__Port="$v";; SMTP_USER) export Smtp__User="$v";; SMTP_PASSWORD) export Smtp__Password="$v";; SMTP_FROM) export Smtp__From="$v";; esac
    done < "$support/smtp.env"
    echo "E-mails : envoi réel par $Smtp__Host."
else
    echo "E-mails : aucun compte SMTP, les e-mails sont enregistrés dans \"$support/outbox\"."
fi
export Logging__LogLevel__Microsoft_EntityFrameworkCore=Warning
cd "$project/app"
# Store future uploads next to the database so switching project folders
# does not lose previously uploaded profile photos.
mkdir -p "$support/uploads"
if [ ! -e uploads ]; then ln -s "$support/uploads" uploads; fi
echo "Démarrage de l'application..."
"$dotnet_bin" Wayfarer.Api.dll > "$support/logs/application.log" 2>&1 &
web_pid=$!
ready=0
for i in $(seq 1 120); do
    if ! kill -0 "$web_pid" 2>/dev/null; then break; fi
    if curl --noproxy '*' --max-time 2 -fsS "$address/api/destinations" >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 1
done
if [ "$ready" != 1 ]; then
    tail -40 "$support/logs/application.log"
    echo "ÉVASION n'a pas démarré. Vérifie les journaux ci-dessus."
    exit 1
fi
echo ""
echo "ÉVASION est prêt : $address"
echo "Compte admin : admin@evasion.example"
echo "Compte agence : agency@evasion.example"
echo "Compte guide : guide@evasion.example"
echo "Mot de passe de démonstration : $(cat "$support/demo-password")"
echo "Garde cette fenêtre ouverte. Ctrl+C pour arrêter."
if [ "$(uname -s)" = Darwin ] && [ "${EVASION_NO_BROWSER:-0}" != 1 ]; then
    open "$address" || true
fi
wait "$web_pid"
