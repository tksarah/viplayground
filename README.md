# vi練習プレイグラウンド

Linux初学者がブラウザ上で安全にviの基本操作を練習できる、授業用の静的Webアプリです。

本物のvi/vimを完全再現するものではありません。学生がモード切り替え、カーソル移動、基本的な編集、`:wq` などの概念をつかむためのシミュレーターです。

## 使い方

GitHub Pagesなどの静的ホスティングに `index.html`, `style.css`, `app.js`, `lessons.json` を置くと動作します。`lessons.json` を `fetch` で読み込むため、ローカル確認では直接ファイルを開くより、簡易Webサーバーを使うのがおすすめです。

```bash
python -m http.server 8000
```

起動後、ブラウザで `http://localhost:8000/` を開きます。

## GitHub Pagesでの公開方法

1. このリポジトリをGitHubへpushします。
2. GitHubのリポジトリ画面で `Settings` を開きます。
3. `Pages` を選び、`Deploy from a branch` を選択します。
4. branchを `main`、folderを `/ (root)` にします。
5. 表示されたGitHub PagesのURLを開きます。

WSL側のgitでpushする場合も、通常どおり `git add .`, `git commit`, `git push` を実行すれば公開できます。

## 対応しているvi操作

- `i`: Insertモードに入る
- `a`: カーソル右側からInsertモードに入る
- `Esc`: Normalモードに戻る
- `:`: Commandモードに入る
- `h`, `j`, `k`, `l`: 左、下、上、右へ移動
- Insertモードでの文字入力
- `Backspace`: 1文字削除
- `x`: カーソル位置の1文字削除
- `dd`: 1行削除
- `yy`: 1行コピー
- `p`: コピーした行を貼り付け
- `:w`, `:q`, `:wq`: 保存・終了の概念をメッセージ表示

## レッスンの追加方法

`lessons.json` にオブジェクトを追加します。

```json
{
  "id": "lesson-10",
  "title": "新しい課題",
  "description": "課題の説明を書きます。",
  "initialText": "start",
  "initialMode": "NORMAL",
  "initialCursor": { "line": 0, "col": 0 },
  "goalText": "goal",
  "goalMode": "NORMAL",
  "requiredCommand": "wq",
  "hint": "ヒントを書きます。"
}
```

判定に使える主な項目は以下です。

- `goalText`: 編集後の全文
- `goalMode`: 期待するモード
- `goalCursor`: 期待するカーソル位置。`line` と `col` は0始まり
- `requiredCommand`: 実行が必要なコマンド。例: `w`, `q`, `wq`

不要な判定項目は省略できます。

## 進捗保存

完了済みレッスンIDと最後に開いたレッスンIDを、ブラウザの `localStorage` に保存します。画面右上の「進捗をリセット」ボタンで初期状態に戻せます。
