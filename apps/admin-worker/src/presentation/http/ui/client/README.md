# admin-island の `data-*` 契約（#470、選択・一括操作は #481）

`admin-island.ts` は 1 本だけ。`/audit` `/clients` `/nfc/analytics`（#470）
`/users` `/user-detail` `/approvals`（#471〜#473）に続き、`/nfc` の選択・
一括操作（#481）も同じスクリプトを読み込んで、自分の HTML に以下の属性を
付けるだけで動く。**共有コンポーネントにはしていない**——作ると全員が
同じファイルを触って衝突する。属性の形だけがここでの契約である。

属性の形を変えたら、**ここを直してから push すること。** 他のセッションは
この表だけを見て自分の画面を作る。

## 並べ替え

```html
<table data-sortable>
  <thead>
    <tr>
      <th data-sort="text">名前</th>
      <th data-sort="number">件数</th>
      <th data-sort="date">更新</th>
    </tr>
  </thead>
  <tbody>
    ...
  </tbody>
</table>
```

`<th data-sort>` の中身をボタンに差し替える。クリックで昇順 → 降順を
トグル。並べ替えるのは `tbody > tr` の並びだけで、サーバーが決めた既定順
（= JS 無しのときに見える順）はそのまま残る。

`kind` は `text` / `number`（桁区切りのカンマは無視）/ `date`
（`Date.parse` で読めるもの）。

## 絞り込み

```html
<input data-filter="<table か ul の id>" hidden placeholder="この一覧から絞り込み" />
```

**叩き台（`<table の id>` 限定）から変えてある。** 当時の `/clients` の
一覧が `<table>` ではなく `<ul>` だったので、`id` を持つ `<table>` にも
`<ul>` にも使えるようにした（`/clients` は #580 で表になり、いま `<ul>` を
対象にする画面は無い。`<ul>` の経路は残してある）。対象の直接の子（`<table>` なら `tbody > tr`、`<ul>` なら
`:scope > li`）を、見えているテキストで部分一致フィルタする。

**文言に「検索」を使わないこと。** サーバー側に `/users/search` のような
本物の検索・ページングがある画面では、「検索」と書くと**いま見えていない
行（2 ページ目など）まで検索したように読める。** ここが見るのは**いま
画面に出ている分だけ**なので、「この一覧から絞り込み」のように、対象が
現在表示中の範囲であることが伝わる文言にする。

**件数は自動で付く。** `input` の直後に「N 件」または「N / 全 M 件
（この一覧から絞り込み）」という `<p>` を足す——絞り込みで行を隠した
ぶん、ページのどこかにある「全 N 件」のような数が古いまま残って嘘になる
のを防ぐため（指摘: 3b）。ページ側が別の場所に総数を出していて、そちらも
生きた数にしたい場合は `data-filter-count="<同じ id>"` を持つ要素を
置けば、絞り込み後の件数がその要素の `textContent` へも書かれる。

## 選択と一括操作

```html
<input type="checkbox" data-select-all="<group>" hidden />
<output data-select-count="<group>">選択したカードに対して操作します。</output>

<table>
  <tbody>
    <tr>
      <td><input type="checkbox" data-select="<group>" name="card_id" value="<id>" /></td>
      ...
    </tr>
  </tbody>
</table>
```

**叩き台のまま。** 変えたのは「どちらを `hidden` にするか」を明文化した
ところだけ。

- **`data-select` のチェックボックスと、一括操作の送信ボタンは `hidden`
  にしない。** これは後付けの便利さではなく**機能そのもの**——
  チェックして素の form を送信すれば、JS が無くても一括操作は成立する
  （絶対条件）。
- **`data-select-all` は `hidden` で描く。** 素のチェックボックスには
  「他のチェックボックスを連動して切り替える」機能が無く、JS が無ければ
  押しても自分自身が on/off になるだけで何も起きない——動かない見た目を
  出さないため。
- **`data-select-count` はサーバーが完結した文を書く。** 「選択した
  カードに対して操作します。」のように、**件数が無くても意味が通る文**に
  しておく。JS が起動すると「3 件選択中」のように件数つきの文へ
  差し替える——「JS が初期値を上書きする前提」にしないこと
  （絶対条件、JS 無しで空欄が残らないように）。

### 「全選択」が選ぶのは、いま見えている行だけ

`data-filter`（絞り込み）で隠れている行は対象にしない。**`truncated`
（一覧が上限で打ち切られている）や絞り込み中に「全部選んだ」と運用者に
読ませると、見ていないカードを止め損なう・見ていないカードまで止める、
という事故になる**（#481 の issue 本文）。

### 絞り込みと選択は依存し合う

`data-filter` が行を隠すとき、その行の中のチェックボックスも外す
（`change` イベントを飛ばす）。**CSS の `hidden` は form の送信を止めない
** ので、見えない行のチェックが付いたまま送信されると、運用者が見ていない
行まで一括操作に入ってしまう。

2 つの関数は互いを import していない——`attachFilter` は「隠した行の
チェックを外して `change` を飛ばす」ところまでやり、`attachSelection`
側がその `change` を拾って件数・全選択の表示を更新するだけ。素の DOM
イベントで繋がっているだけなので、`data-filter` を使わない画面で
`data-select` だけを使っても問題なく動く。

## コピー

```html
<button data-copy="<コピーする文字列>" hidden>コピー</button>
```

クリックで `navigator.clipboard.writeText()`。失敗した場合（API が無い・
許可されない）はボタンの文言が「コピーできません（選択してコピーして
ください）」に変わる——失敗を黙って握りつぶさない。

## タブ

```html
<div data-tabs>
  <button data-tab="a">A</button>
  <button data-tab="b">B</button>
  <section data-panel="a">...</section>
  <section data-panel="b">...</section>
</div>
```

**この issue の 3 画面では使っていない。** #454 の解析 6 区画を縦一列の
ままにする、という明示の判断のため（利用者は「解析はガッチガチに見た
い」と言っており、半分をタブの裏へ隠すのは逆行する）。それでも契約として
渡す以上、未使用のまま置かない——挙動は `admin-island.test.ts` で、見本は
`preview:html` の `tabs-sample.html`（架空データ）で確かめられる。

JS が無ければ `<section>` は誰にも隠されず、見出し付きで縦に並ぶ
（絶対条件）。JS がある場合は既定で 1 枚目の `data-panel` だけが見える。
`data-tab` に対応する `data-panel` が無くても、クリックしても落ちない。

## 吹き出し

```html
<rect data-tip="2026-11-01 · 12 タップ"></rect>
```

ホバー/フォーカスで、対応するカード（Kiwa の色トークンに合わせた小さな
枠）を出す。ブラウザ既定の `title` ツールチップは使わない——見た目を
選べず、運用者から「デザインに AI 味が強い」と言われている画面だから。

いまは `/nfc/analytics` のグラフの `<rect>` にしか付けていない。
`tabindex="0"` を自動で足すので、マウスが無くても辿れる。

## 通知

```html
<p data-notice>保存しました。</p>
```

**叩き台（「既存の `?notice=` をトーストに」）から変えてある。** `/users`
のように `?notice=suspended` のようなコードを URL へ積む画面は、サーバー
側で既に人の読む文へ変換している。JS 側で `?notice=` を読んでコードから
文を組み直すと、**同じ文言がサーバーと JS の 2 箇所に分かれ**、片方だけ
直る事故が起きる（指摘: 3b）。

代わりに、**サーバーが描いた人の読む文そのもの**に `data-notice` を付ける
——リダイレクト経由でもその場描画でも、どちらの経路で出した文でも同じ
属性で拾える。JS はその要素を見つけたら、同じ文でトーストを足す。
**要素自体は消さない。** トーストが数秒で消えても、本文には同じ文が残る
（絶対条件）。

## 共通の絶対条件

- JS が無くても全画面が読める。上の属性はほとんどが**後付けの便利さ**
  で、前提にしない——**例外は `data-select`（選択のチェックボックス）と
  一括操作の送信ボタンで、これらは `hidden` にしない。** 機能そのもの
  だから。
- インライン `<script>` も `onclick` も使わない（CSP: `script-src
'self'`）。
- `hidden` で描いた要素（絞り込み欄・コピーボタン・全選択）は、対応する
  `attach*` が呼ばれたときに JS が外す。呼ばれなければ `hidden` のまま
  —— 壊れたページではなく、「JS 無しのときはそもそも無い機能」になる。

## `admin-island.test.ts` から Worker 本体の `.tsx` を import しない

`ui/client/**` の型検査は `tsconfig.client.json`（DOM の型だけ、`Env` /
`Fetcher` / `D1Database` のような Workers の ambient 型を持たない）が
見る——Worker 本体の `tsconfig.json`（`types: ["./worker-configuration.d.ts",
...]`）とは別の型環境になっている（このファイルの先頭の「共有コンポーネント
にはしていない」とは別の理由での分離）。

`admin-island.test.ts` から `client-detail-page.tsx` のような Worker 側の
page component を import すると、`tsconfig.client.json` の型検査がその
import グラフを辿ってしまう——`client-detail-page.tsx` は `../csrf` を
import しており、`csrf.ts` → `types.ts` → `composition/container.ts`
（DI 本体、DB・RPC gateway を抱える）まで芋づる式につながる。`container.ts`
側は `Env` 型を前提にしたコードなので、`tsconfig.client.json` の型環境
（`types: []`）では解決できず、無関係なファイルで型検査が落ちる（#543 で
一度踏んだ）。

実在する画面の markup を検査したいときは、`admin-island.test.ts` 側には
実際の class 文字列を埋め込んだ fixture を置き、画面そのものの検証は
`test/*.test.ts`（workerd 側、`tsconfig.json` 本体の型環境）で実在のルートを
fetch する形に分けること。
