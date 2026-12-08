#!/bin/bash
directory=dist
branch=gh-pages
build_command() {
  npm run build
}

echo -e "\033[0;32mDeleting old content...\033[0m"
rm -rf $directory

echo -e "\033[0;32mChecking out $branch...\033[0m"
git worktree add $directory $branch

echo -e "\033[0;32mGenerating site...\033[0m"
build_command

echo -e "\033[0;32mCreating CNAME configs...\033[0m"
cp ./CNAME $directory/

echo -e "\033[0;32mVerifying generated 404.html...\033[0m"
test -s "$directory/404.html" &&
  grep -q 'noindex, follow' "$directory/404.html" || exit 1

echo -e "\033[0;32mDeploying $branch branch...\033[0m"
cd $directory &&
  git add --all &&
  git commit -m "Deploy updates" &&
  git push origin $branch

echo -e "\033[0;32mCleaning up...\033[0m"
git worktree remove $directory
