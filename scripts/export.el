;;; export.el --- Export the sample pages to HTML in batch mode  -*- lexical-binding: t; -*-

;; Runs in the pinned Emacs image (docker/Dockerfile), started by
;; scripts/export.mjs:
;;
;;   emacs --batch -Q -l scripts/export.el OUTDIR FILE.org...
;;
;; Each FILE.org is exported to OUTDIR/FILE.html.  The sample pages name
;; the setup file by relative path (#+SETUPFILE: ../github.setup), so an
;; export tests the setup file in this checkout, not a released one.

;;; Code:

(require 'package)
(setq package-user-dir (or (getenv "ELPA_DIR") (error "ELPA_DIR is not set")))
(package-initialize)

(require 'ox-html)
(require 'htmlize)

(unless (string-prefix-p "9.8." (org-version))
  (error "Expected Org 9.8.x from GNU ELPA, but loaded Org %s" (org-version)))

;; Code blocks get htmlize's CSS classes instead of inline colours
;; (decision 7).  Users set the same thing in their own Emacs config.
(setq org-html-htmlize-output-type 'css)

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
  (dolist (file files)
    (let ((target (expand-file-name
                   (concat (file-name-base file) ".html") outdir)))
      (with-current-buffer (find-file-noselect file)
        ;; ox-html makes up ids such as "org1a2b3c4" with `random'.
        ;; Seeding it with the file name gives the same ids every time.
        (random (file-name-nondirectory file))
        (org-export-to-file 'html target)
        (kill-buffer))
      (message "Exported %s to %s" file target))))

;;; export.el ends here
