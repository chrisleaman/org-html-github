#!/usr/bin/env bash
# The release job's git logic (decision 11 and Routine choices, Q12), run by
# .github/workflows/release.yml and tested by tests/release.spec.ts.
#
#   scripts/release.sh last [rev]             the last release's tag before rev, HEAD by default
#   scripts/release.sh next                   the next release's tag, or nothing when no release is due
#   scripts/release.sh plan [remote] [branch] what the release job does, as lines for $GITHUB_OUTPUT
#   scripts/release.sh commit <tag>           the release-only commit, with dist/, tagged <tag>
#   scripts/release.sh push <tag> [remote]    pushes the tag alone
#   scripts/release.sh notes <tag>            the release notes: the commits that <tag> released
#
# Release tags sit on release-only commits beside main, not on main, so git
# describe on main cannot find them. The last release is the highest vX.Y.Z
# tag whose commit's parent is an ancestor of main. The commits since then
# decide the next version, from their Conventional Commits messages:
#
#   fix: ...                        a patch
#   feat: ...                       a minor
#   type!: ..., or a footer line
#   BREAKING CHANGE: ...            a major, whatever the type
#   anything else                   no release
#
# With no earlier release, the first release is v1.0.0.
#
# The script never moves a branch, never pushes one, and never forces a push,
# so a tag, once pushed, stays where it is. It runs in bash 3.2 too, the bash
# that macOS ships.

set -euo pipefail

release_tag='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
# A Conventional Commits header: a type, an optional (scope), an optional !,
# then a colon and a space.
header='^([[:alpha:]]+)(\([^()]*\))?(!?): '
# The footer that marks a breaking change, at the start of a line of the body.
breaking_footer=$'(^|\n)BREAKING[ -]CHANGE: '

die() {
  printf 'release.sh: %s\n' "$*" >&2
  exit 1
}

check_tag_name() {
  [[ $1 =~ $release_tag ]] || die "$1 is not a release tag, vX.Y.Z"
}

# Prints the release tags, highest version first.
release_tags() {
  git tag --list 'v*' --sort=-version:refname | grep -E "$release_tag" || true
}

# Prints the last release before <rev>: the highest release tag whose
# commit's parent is an ancestor of <rev>. Skips the tag named <exclude>.
last_release() {
  local rev=$1 exclude=${2:-} tag
  for tag in $(release_tags); do
    if [ "$tag" != "$exclude" ] && git merge-base --is-ancestor "$tag^" "$rev" 2>/dev/null; then
      printf '%s\n' "$tag"
      return 0
    fi
  done
}

# Prints the range of the commits that a release at <rev> holds: those since
# the release <last>, or every commit when <last> is empty.
range_since() {
  if [ -n "$2" ]; then printf '%s..%s\n' "$2" "$1"; else printf '%s\n' "$1"; fi
}

# Prints the commits of a range, oldest first and without merge commits, as
# "<short hash> NUL <message> NUL" records.
commits_of() {
  git log --reverse --no-merges --format='%h%x00%B%x00' "$1"
}

# Sets commit_level to major, minor, patch or none for one commit message.
classify() {
  local message=$1 subject body=''
  subject=${message%%$'\n'*}
  case $message in *$'\n'*) body=${message#*$'\n'} ;; esac
  commit_level=none
  if [[ $body =~ $breaking_footer ]]; then
    commit_level=major
  elif [[ $subject =~ $header ]]; then
    if [ -n "${BASH_REMATCH[3]}" ]; then
      commit_level=major
    else
      # Conventional Commits types are not case-sensitive.
      shopt -s nocasematch
      case ${BASH_REMATCH[1]} in
        feat) commit_level=minor ;;
        fix) commit_level='patch' ;;
      esac
      shopt -u nocasematch
    fi
  fi
}

# Prints the highest level among the commits of a range.
level_of_range() {
  local level=none hash message
  while IFS= read -r -d '' hash && IFS= read -r -d '' message; do
    classify "$message"
    case $commit_level in
      major) level=major ;;
      minor) if [ "$level" != major ]; then level=minor; fi ;;
      patch) if [ "$level" = none ]; then level='patch'; fi ;;
    esac
  done < <(commits_of "$1")
  printf '%s\n' "$level"
}

# Prints the tag of the next release at HEAD, or nothing when none is due.
next_release() {
  local last level major minor patch
  last=$(last_release HEAD)
  level=$(level_of_range "$(range_since HEAD "$last")")
  if [ "$level" = none ]; then return 0; fi
  if [ -z "$last" ]; then
    echo v1.0.0
    return 0
  fi
  IFS=. read -r major minor patch <<<"${last#v}"
  case $level in
    major) echo "v$((major + 1)).0.0" ;;
    minor) echo "v$major.$((minor + 1)).0" ;;
    patch) echo "v$major.$minor.$((patch + 1))" ;;
  esac
}

# Prints what the release job does at HEAD, as key=value lines, and says why
# on stderr:
#
#   state=release   a release is due, and tag= names it
#   state=released  HEAD was released already, as tag=: a rerun after the
#                   tag was pushed, which finishes that release
#   state=stale     <branch> on <remote> has moved past HEAD, so the run for
#                   that newer push releases these commits too
#   state=none      no release is due
plan() {
  local remote=${1:-origin} branch=${2:-main} head remote_head last state tag=''
  head=$(git rev-parse HEAD)
  remote_head=$(git ls-remote --refs "$remote" "refs/heads/$branch" | cut -f1)
  [ -n "$remote_head" ] || die "$remote has no branch $branch"
  last=$(last_release HEAD)

  if [ -n "$last" ] && [ "$(git rev-parse "$last^")" = "$head" ]; then
    state=released
    tag=$last
    echo "This commit was released as $tag already." >&2
  elif [ "$head" != "$remote_head" ]; then
    state=stale
    echo "$branch on $remote is at $remote_head, not at this commit, $head, so this run releases nothing. The run for $remote_head releases these commits." >&2
  else
    tag=$(next_release)
    if [ -n "$tag" ]; then
      state=release
      echo "The commits since ${last:-the start} cut $tag." >&2
    else
      state=none
      echo "No release is due: no fix, feat or breaking change since ${last:-the start}." >&2
    fi
  fi
  printf 'state=%s\ntag=%s\n' "$state" "$tag"
}

# Makes the release-only commit: HEAD's tree plus dist/, with HEAD as its one
# parent. Tags it, and prints it. It builds the tree in an index of its own,
# so that no branch, file or staged change in the checkout moves.
commit_release() {
  local tag=$1 index tree commit
  check_tag_name "$tag"
  if git rev-parse --quiet --verify "refs/tags/$tag" >/dev/null; then die "$tag exists already"; fi
  [ -n "$(ls -A dist 2>/dev/null)" ] || die "dist/ is missing or empty. Build it first."

  index="$(git rev-parse --absolute-git-dir)/release-index"
  rm -f "$index"
  GIT_INDEX_FILE=$index git read-tree HEAD
  GIT_INDEX_FILE=$index git add --force -- dist
  tree=$(GIT_INDEX_FILE=$index git write-tree)
  rm -f "$index"

  commit=$(git commit-tree "$tree" -p HEAD \
    -m "chore(release): $tag" \
    -m "The release-only commit for $tag: the tree of $(git rev-parse --short HEAD) on main, plus the built dist/. Only release commits hold dist/ (decision 11).")
  git tag --annotate --message "$tag" "$tag" "$commit"
  printf '%s\n' "$commit"
}

# Pushes the tag alone, then checks that the remote has it. Without a +, git
# refuses to move a tag that the remote has already, so the push fails then.
push_tag() {
  local tag=$1 remote=${2:-origin} local_tag remote_tag
  check_tag_name "$tag"
  local_tag=$(git rev-parse --quiet --verify "refs/tags/$tag") || die "there is no tag $tag"
  git push --no-follow-tags "$remote" "refs/tags/$tag:refs/tags/$tag"
  remote_tag=$(git ls-remote --refs "$remote" "refs/tags/$tag" | cut -f1)
  [ "$remote_tag" = "$local_tag" ] || die "the remote has $tag at ${remote_tag:-nothing}, not at $local_tag"
}

# Copies the notes from stdin with every @ of each "- <subject> (<hash>)"
# line inside a code span, so that GitHub links no @-mention in the release
# and notifies no one:
#
# - A subject with an @ and no backtick gets each word that holds an @ in a
#   span of one backtick. The line has no other backtick to pair with.
# - A subject with an @ and a backtick goes into spans whole, because a span
#   that the subject opens in one word could close inside another and leave
#   an @ outside. The fence is one backtick longer than the longest run in
#   the subject, so it pairs only with itself, and a space inside each end,
#   which CommonMark drops, lets the subject start or end with a backtick.
#   Issue numbers such as #13 or (#13) stay outside, so that they still link.
quote_mentions() {
  # Each match() sets the globals RSTART and RLENGTH, which the next call,
  # in a function too, overwrites, so each position is saved at once.
  # shellcheck disable=SC2016 # $0 and the backticks are awk's, not the shell's.
  awk '
    # Puts the text in a padded span, with the spaces at its ends outside.
    function span(text, fence,   lead, trail) {
      match(text, /^ */); lead = substr(text, 1, RLENGTH); text = substr(text, RLENGTH + 1)
      match(text, / *$/); trail = substr(text, RSTART); text = substr(text, 1, RSTART - 1)
      return text == "" ? lead trail : lead fence " " text " " fence trail
    }
    function quote(subject,   longest, rest, fence, out, n, words, i, start, length_) {
      if (index(subject, "@") == 0) return subject
      if (index(subject, "`") == 0) {
        n = split(subject, words, "[ ]")
        for (i = 1; i <= n; i++) {
          if (index(words[i], "@") > 0) words[i] = "`" words[i] "`"
          out = (i == 1) ? words[i] : out " " words[i]
        }
        return out
      }
      longest = 0
      rest = subject
      while (match(rest, /`+/)) {
        if (RLENGTH > longest) longest = RLENGTH
        rest = substr(rest, RSTART + RLENGTH)
      }
      fence = "`"
      for (i = 0; i < longest; i++) fence = fence "`"
      out = ""
      rest = subject
      while (match(rest, /\(#[0-9]+\)|#[0-9]+/)) {
        start = RSTART
        length_ = RLENGTH
        out = out span(substr(rest, 1, start - 1), fence) substr(rest, start, length_)
        rest = substr(rest, start + length_)
      }
      return out span(rest, fence)
    }
    /^- / && match($0, / \([0-9a-f]+\)$/) {
      hash = substr($0, RSTART)
      print "- " quote(substr($0, 3, RSTART - 3)) hash
      next
    }
    { print }
  '
}

# Prints the release notes of <tag>: each commit since the release before
# it, as one line under its kind. An issue number in a subject still links.
notes() {
  local tag=$1 main previous hash message line
  local breaking='' features='' fixes='' other='' first=1
  check_tag_name "$tag"
  main=$(git rev-parse --quiet --verify "$tag^") || die "there is no tag $tag"
  previous=$(last_release "$main" "$tag")

  while IFS= read -r -d '' hash && IFS= read -r -d '' message; do
    # Each record after the first starts with the newline that ends the one before.
    line="- ${message%%$'\n'*} (${hash#$'\n'})"$'\n'
    classify "$message"
    case $commit_level in
      major) breaking+=$line ;;
      minor) features+=$line ;;
      patch) fixes+=$line ;;
      *) other+=$line ;;
    esac
  done < <(commits_of "$(range_since "$main" "$previous")")

  for section in "Breaking changes:$breaking" "Features:$features" "Fixes:$fixes" "Other changes:$other"; do
    [ -n "${section#*:}" ] || continue
    if [ "$first" = 1 ]; then first=0; else printf '\n'; fi
    printf '## %s\n\n%s' "${section%%:*}" "${section#*:}"
  done | quote_mentions
}

cd "$(git rev-parse --show-toplevel)"

subcommand=${1:-}
if [ $# -gt 0 ]; then shift; fi
case $subcommand in
  last)
    rev=${1:-HEAD}
    git rev-parse --quiet --verify "$rev^{commit}" >/dev/null || die "$rev is not a commit"
    last_release "$rev"
    ;;
  next) next_release ;;
  plan) plan "$@" ;;
  commit) [ $# -eq 1 ] || die 'usage: release.sh commit <tag>'; commit_release "$1" ;;
  push) [ $# -ge 1 ] || die 'usage: release.sh push <tag> [remote]'; push_tag "$@" ;;
  notes) [ $# -eq 1 ] || die 'usage: release.sh notes <tag>'; notes "$1" ;;
  *) die 'usage: release.sh last [rev] | next | plan [remote] [branch] | commit <tag> | push <tag> [remote] | notes <tag>' ;;
esac
