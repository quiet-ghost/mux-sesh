#!/usr/bin/env sh
# Starts the Publish to npm workflow and follows it to the end. npm trusted publishing (OIDC) only
# trusts that workflow, so a release cannot be published from this machine; this script only
# dispatches the workflow with `gh` and pulls the release commit and tag when it succeeds.
# Prompts use gum (https://github.com/charmbracelet/gum).
#
# Usage: bun run release [major|minor|patch|X.Y.Z]   (no argument: choose from a menu)

set -eu

branch=master
workflow=publish.yml
usage="usage: bun run release [major|minor|patch|X.Y.Z]"
accent=212

if ! command -v gum > /dev/null; then
    echo "release: gum is not installed. Install it (pacman -S gum, or brew install gum) and try again." >&2
    exit 1
fi

fail() {
    gum log --level error "$1" >&2
    exit 1
}

cancelled() {
    gum log --level warn "Cancelled; nothing was started."
    exit 1
}

# Prints the version after applying a bump. Arguments: version bump.
bumped() {
    echo "$1" | awk -F. -v bump="$2" '{
        if (bump == "major") print $1 + 1 ".0.0"
        else if (bump == "minor") print $1 "." $2 + 1 ".0"
        else print $1 "." $2 "." $3 + 1
    }'
}

[ $# -le 1 ] || fail "$usage"
choice=${1:-}

command -v gh > /dev/null || fail "gh is not installed. Install the GitHub CLI and run 'gh auth login'."
gh auth status > /dev/null 2>&1 || fail "gh is not signed in. Run 'gh auth login', then try again."

# The workflow builds origin/master, so stop if this checkout would release something else.
[ "$(git branch --show-current)" = "$branch" ] || fail "Check out $branch first; the workflow releases $branch."
[ -z "$(git status --porcelain --untracked-files=no)" ] || fail "The working tree has uncommitted changes. Commit or stash them first."
gum spin --show-error --title "Fetching origin/$branch..." -- git fetch --quiet origin "$branch" ||
    fail "Could not fetch origin/$branch. Check your network and access to the repository."
[ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$branch")" ] ||
    fail "$branch and origin/$branch differ. Push or pull until they match, then try again."

current=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json)
[ -n "$current" ] || fail "Could not read the version from package.json."
commit=$(git log -1 --format='%h %s')

gum style --border rounded --border-foreground "$accent" --padding "0 2" --margin "1 0" \
    "$(gum style --bold --foreground "$accent" 'mux-sesh release')" \
    "Current  $current" \
    "Branch   $branch" \
    "Commit   $commit"

if [ -z "$choice" ]; then
    choice=$(gum choose --header "What kind of release?" --label-delimiter ":" \
        "patch  $current → $(bumped "$current" patch)   fixes only:patch" \
        "minor  $current → $(bumped "$current" minor)   new features:minor" \
        "major  $current → $(bumped "$current" major)   breaking changes:major" \
        "custom version...:custom") || cancelled

    if [ "$choice" = custom ]; then
        choice=$(gum input --header "Version to release" --placeholder "X.Y.Z") || cancelled
    fi
fi

case $choice in
major | minor | patch)
    bump=$choice
    version=
    next=$(bumped "$current" "$bump")
    ;;
[0-9]*.[0-9]*.[0-9]*)
    bump=patch # The workflow requires a bump; an explicit version overrides it.
    version=$choice
    next=$version
    ;;
*) fail "'$choice' is not a bump or a version. $usage" ;;
esac

existing=$(gum spin --show-output --title "Checking tag v$next..." -- git ls-remote --tags origin "refs/tags/v$next") ||
    fail "Could not read tags from origin. Check your network and access to the repository."
[ -z "$existing" ] || fail "Tag v$next already exists on origin. Choose another version."

gum confirm --default=false --affirmative "Release" --negative "Cancel" \
    "Release mux-sesh $current → $next from $branch?" || cancelled

if [ -n "$version" ]; then
    output=$(gum spin --show-output --title "Starting $workflow..." -- \
        gh workflow run "$workflow" --ref "$branch" -f bump="$bump" -f version="$version") ||
        fail "gh could not start $workflow; nothing was released. ${output:-}"
else
    output=$(gum spin --show-output --title "Starting $workflow..." -- \
        gh workflow run "$workflow" --ref "$branch" -f bump="$bump") ||
        fail "gh could not start $workflow; nothing was released. ${output:-}"
fi

run_id=$(echo "$output" | sed -n 's|.*/actions/runs/\([0-9][0-9]*\).*|\1|p' | head -n 1)
[ -n "$run_id" ] ||
    fail "The workflow started, but gh did not return its run. Follow it with 'gh run list --workflow $workflow'."
gum log --level info "Started run $run_id: $(echo "$output" | grep -o 'https://[^ ]*' | head -n 1)"

if ! gh run watch "$run_id" --exit-status; then
    fail "The release run failed. Read 'gh run view $run_id --log-failed'. A run that failed before publishing can be retried with 'bun run release $next'."
fi

gum spin --show-error --title "Pulling the release commit and tag..." -- \
    sh -c 'git pull --quiet --ff-only --no-tags origin "$1" && git fetch --quiet origin tag "v$2"' sh "$branch" "$next" ||
    fail "mux-sesh $next is released, but pulling it failed. Run 'git pull --ff-only' on $branch."

gum style --border rounded --border-foreground 2 --padding "0 2" --margin "1 0" \
    "$(gum style --bold --foreground 2 "✓ Released mux-sesh $next")" \
    "npm install -g mux-sesh@$next"
