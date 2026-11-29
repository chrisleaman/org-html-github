# The pinned export environment (Routine choices, Q8): Emacs 31.1, with Org
# 9.8.13 from GNU ELPA and htmlize 1.59 from NonGNU ELPA. The base image is
# pinned by digest and each package tarball by its SHA-256, so every build of
# this image exports the sample pages the same way.
FROM silex/emacs:31.1-alpine@sha256:9359a84da80d3e831d1484b612eb721bc2c199510bcfdaa86dcac71fb1c88704

# scripts/export.el loads the packages from ELPA_DIR. HOME points somewhere
# writable, because on Linux the export runs as the calling user, who has no
# home folder in the image.
ENV ELPA_DIR=/opt/elpa HOME=/tmp

# ELPA serves only a package's current version as a .tar, and drops older
# versions, so a pinned tarball disappears once the package moves on. Each
# tarball therefore comes from ELPA first and, failing that, from the
# d12frosted/elpa-mirror git mirror at a pinned commit. A bump changes the
# version, the SHA-256 and the mirror commit together.
ARG ELPA_MIRROR=https://raw.githubusercontent.com/d12frosted/elpa-mirror/3c2a644c65eae29728f1a79e8252ac77e4075c63

RUN set -eu; \
    cd /tmp; \
    fetch() { curl -fsSL -o "$1" "$2" || curl -fsSL -o "$1" "$3"; }; \
    fetch org.tar https://elpa.gnu.org/packages/org-9.8.13.tar \
      "$ELPA_MIRROR/gnu/org-9.8.13.tar"; \
    fetch htmlize.tar https://elpa.nongnu.org/nongnu/htmlize-1.59.tar \
      "$ELPA_MIRROR/nongnu/htmlize-1.59.tar"; \
    printf '%s  %s\n' \
      58b0d27649837d4053ff57e13165f3468b07e6b835ff46100b4caf6b0098f1e9 org.tar \
      5927ec1b7672dc7af5576d383cab38873021643df4037532b3c778b29f7de359 htmlize.tar \
      | sha256sum -c -; \
    emacs --batch -Q --eval '(progn \
      (setq package-user-dir (getenv "ELPA_DIR")) \
      (package-install-file "/tmp/org.tar") \
      (package-install-file "/tmp/htmlize.tar"))'; \
    rm org.tar htmlize.tar; \
    chmod -R a+rX "$ELPA_DIR"
