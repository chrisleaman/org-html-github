;;; export.el --- Export the sample pages to HTML in batch mode  -*- lexical-binding: t; -*-

;; Runs in the pinned Emacs image (docker/Dockerfile), started by
;; scripts/export.mjs:
;;
;;   emacs --batch -Q -l scripts/export.el OUTDIR FILE.org...
;;
;; Each FILE.org is exported to OUTDIR/FILE.html.  The sample pages name
;; the setup file by relative path (#+SETUPFILE: ../github.setup), so an
;; export tests the setup file in this checkout, not a released one.
;;
;; The live demo's copies of the sample pages name the setup file by its
;; jsDelivr URL instead (scripts/demo.mjs).  For them, EXPORT_SETUP_URL
;; holds that URL, the one remote file that the export may fetch.

;;; Code:

(require 'package)
(setq package-user-dir (or (getenv "ELPA_DIR") (error "ELPA_DIR is not set")))
(package-initialize)

(require 'ox-html)
(require 'htmlize)

(unless (string-prefix-p "9.8." (org-version))
  (error "Expected Org 9.8.x from GNU ELPA, but loaded Org %s" (org-version)))

;; Org fetches a remote setup file only when its URL matches
;; org-safe-remote-resources, and otherwise asks, which batch mode cannot
;; do.  The `safe' policy never asks: it fetches the URL that
;; EXPORT_SETUP_URL names and nothing else.  The sample pages themselves
;; fetch nothing.
(defconst export-setup-url
  (let ((url (getenv "EXPORT_SETUP_URL")))
    (and url (not (string-empty-p url)) url)))
(setq org-resource-download-policy 'safe
      org-safe-remote-resources
      (and export-setup-url
           (list (concat "\\`" (regexp-quote export-setup-url) "\\'"))))

;; Code blocks get htmlize's CSS classes instead of inline colours
;; (decision 7).  Users set the same thing in their own Emacs config.
(setq org-html-htmlize-output-type 'css)

;; The sample pages that may set an export variable with #+BIND.
;; samples/code-inline.org sets org-html-htmlize-output-type back to
;; inline-css, to export as an Emacs without the setting does.  Every
;; other page ignores #+BIND, as a user's Emacs does by default, so a
;; #+BIND line in github.setup, which the theme never uses (decision 2),
;; cannot make the tests pass while it does nothing for users.
(defconst export-bind-pages '("code-inline"))

;; In batch mode Emacs has no colour display, so its faces have no
;; colours, and htmlize would write inline styles with no colour in them.
;; Give the faces that code uses the colours that Emacs's own default
;; faces have on a light background, as the faces of a user's Emacs
;; would.  Only inline-css exports use them: with the css output type,
;; htmlize writes class names alone.
(dolist (face '((font-lock-comment-face . "#b22222")
                (font-lock-string-face . "#8b2252")
                (font-lock-keyword-face . "#a020f0")
                (font-lock-builtin-face . "#483d8b")
                (font-lock-function-name-face . "#0000ff")
                (font-lock-variable-name-face . "#a0522d")
                (font-lock-type-face . "#228b22")
                (font-lock-constant-face . "#008b8b")))
  (set-face-foreground (car face) (cdr face)))

;; diff-mode refines each hunk by running the diff program, and the
;; BusyBox diff in the image cannot write the output that it reads, so a
;; diff block would stop the export.  A user's Emacs does refine, and
;; adds org-diff-refine-* spans inside the added and removed lines that
;; these exports never hold, so the tests never see them.  The theme
;; gives them no colour of their own, so they take the colour of the
;; line around them.
(setq diff-refine nil)

;; Keep each export the same from run to run and machine to machine, so
;; that the screenshot baselines hold.  The footer would otherwise show
;; the export time and the name of whoever ran the export.
(setq org-export-time-stamp-file nil
      user-full-name ""
      user-mail-address "")

(setq make-backup-files nil
      create-lockfiles nil)

(let ((outdir (pop command-line-args-left))
      (files command-line-args-left))
  ;; Stop Emacs from visiting the arguments as files once this script ends.
  (setq command-line-args-left nil)
  (unless (and outdir files)
    (error "Usage: emacs --batch -Q -l export.el OUTDIR FILE.org..."))
  (make-directory outdir t)
  ;; Fetch the remote setup file once, before any page, so that a fetch
  ;; that fails stops the export instead of leaving the pages without the
  ;; theme.  Org keeps it in its cache, and every page reads it from there.
  (when export-setup-url
    (org-file-contents export-setup-url)
    (message "Fetched %s" export-setup-url))
  (dolist (file files)
    (let ((target (expand-file-name
                   (concat (file-name-base file) ".html") outdir)))
      (with-current-buffer (find-file-noselect file)
        ;; ox-html makes up ids such as "org1a2b3c4" with `random'.
        ;; Seeding it with the file name gives the same ids every time.
        (random (file-name-nondirectory file))
        (let ((org-export-allow-bind-keywords
               (member (file-name-base file) export-bind-pages)))
          (org-export-to-file 'html target))
        (kill-buffer))
      (message "Exported %s to %s" file target))))

;;; export.el ends here
