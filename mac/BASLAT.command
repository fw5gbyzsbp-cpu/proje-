#!/bin/bash
# Kalibre — uygulamayı başlatır. Artık Masaüstündeki / Launchpad'deki Kalibre simgesi yeterli;
# bu dosya yedek yol olarak duruyor:  bash mac/BASLAT.command
KALIBRE_UYGULAMA= exec /bin/bash "$(dirname "${BASH_SOURCE[0]}")/uygulama.sh" ac
