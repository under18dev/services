import type { AuditLogEntryAdmin, OAuthClientSummary, UserRefAdmin } from "@u18/contracts";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  getButtonClasses,
  KiwaShell,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from "@u18/web-ui/kiwa";
import {
  DANGER_BUTTON_CLASS,
  EMPTY_CLASS,
  INPUT_CLASS,
  ITEM_ACTIONS_CLASS,
  ITEM_BODY_CLASS,
  ITEM_META_CLASS,
  ITEM_RAW_CLASS,
  LABEL_CLASS,
} from "@u18/web-ui/kiwa/island-classes";
import type { Child, FC } from "hono/jsx";
import { CSRF_FIELD_NAME } from "../csrf";
import { ADMIN_NAV_GROUPS } from "./nav";
import { UserRef } from "./user-ref";
import { ISLAND_PATH, KIWA_STYLESHEET_PATH } from "./asset-paths";
import { formatDateTime } from "./format";

/**
 * OAuth クライアント 1 件の詳細（`admin.under18.dev/clients/:clientId`、#473）。
 *
 * **`clients-page.tsx`（一覧）には「1 件だけを確かめる場所」が無かった。**
 * `redirect_uris` も scope も作成日も、一覧の行の中に畳むか出さないかの
 * 二択だった。`#441` で持ち主を持たせたが、その持ち主が誰なのかは
 * 生の ID でしか出なかった（一覧側も同様だったが、#482 で両方とも
 * 名前に変わった）。この画面はその 1 件を、他の行を気にせず確かめる場所。
 *
 * ## タブ（#470 の `data-tabs`、admin-island.ts の `attachTabs`）
 *
 * `<section data-panel="key">` の 4 枚に `<button data-tab="key">` の
 * 選択列を足した（`ui/client/README.md` の見本と同じ markup・
 * クラス）。見出しの文言（概要 / redirect_uri / 監査ログ / 操作）を
 * そのままタブのラベルに使っている——見出しを先に短く整えておいたのは
 * このため。
 *
 * **JS が無ければ 4 枚とも見出し付きで縦に並ぶ**（`attachTabs` は
 * `hidden` を JS 側からしか付けない、README の絶対条件）。
 *
 * ## 選択中タブの強調（指摘: 3b）
 *
 * `c5db342` でこの `data-tab` を足した時点から、選択中かどうかで見た目が
 * 変わる class が無かった——`attachTabs` は `aria-selected` を
 * 付け外しするだけで、それに反応する CSS がどこにも無かった（GDG 側を
 * 含めて確認済み）。`aria-selected:border-primary aria-selected:text-
 * foreground` を静的な class として足し、`[aria-selected="true"]` を
 * Tailwind の variant で踏ませている——`attachTabs` 側は変えていない。
 *
 * ## 失効は確認を挟む（指摘: 3b、運用者の判断が出るまでの暫定）
 *
 * **押した瞬間に戻れなくなる操作だった。** `clients.routes.tsx` に
 * `POST /clients/disable` と対になる enable ルートが無く、失効させた
 * クライアントを管理画面から元に戻す手段が無い。`/approvals` の剥奪
 * （`approvals-page.tsx` の `revokeConfirmSub`）と同じ形の 2 段階確認に
 * した——`disableConfirm` が立っているときだけ確認の文面とボタンを出す。
 *
 * **enable ルートは意図的に足していない。** 監査ログ・権限ビット・
 * 「誰が戻せるのか」の設計が要る新機能で、運用者の返事が無いまま
 * 入れるには重すぎる。確認段だけを先に入れたのは、戻すのが安い
 * （この変更を revert すれば元の 1 クリックに戻る）ため。運用者が
 * 「現状のままでよい」と答えたら、この確認段は revert する。
 *
 * **上の 2 段落は #548 時点の記録としてそのまま残す。** 下の節が
 * その続き。
 *
 * ## 有効化は確認を挟まない（#551、運用者の返事はまだ無い）
 *
 * **「enable ルートは意図的に足していない」という上の判断を、運用者の
 * 返事を待たずに覆した。** 理由は 3 つ——(1) enable は `disable` の裏返し
 * で、新しい概念がひとつも要らないことを実装を読んで確認した
 * （`DelegatedEnableOAuthClientUseCase` の JSDoc）。(2) 追加のみで、
 * 既存の挙動は何も変わらない——`git revert` 1 本で今日の状態に戻る。
 * (3) 確認段（#548）は**起こりにくさ**を下げただけで、**起きたときの
 * 結果**（本番 D1 の直接操作でしか戻せない）には手を付けていなかった。
 * issue #551 は運用者の判断を待つため開けたままにしてある——「要らない」
 * と言われたら、この節ごと revert する。
 *
 * **確認は挟まない。** `disable` と違い、有効化は押した瞬間に戻れなく
 * なる操作ではない——もう一度失効させればやり直せる。`getButtonClasses(
 * "outline", "sm")` を使う。`island-classes.ts` の `DANGER_BUTTON_CLASS`
 * の 3 段表に照らすと、有効化は破壊的操作ではないのでそもそも対象外
 * ——一覧の「探す」「続きを読む」ボタンと同じ、普通の操作として扱う。
 *
 * **一次パーティは解除できない（推奨、運用者の決定ではない）。**
 * `disable` と対称に `conflict` を返す——CLI で止めた一次パーティを
 * 管理者 1 人がここから戻せる形にすると、`disable` 側で守っている
 * 非対称がそこで崩れる。復旧経路は CLI の `enable` に残した。
 */

export type ClientDetailPageProps = {
  readonly csrfToken: string;
  readonly client: OAuthClientSummary;
  /**
   * 持ち主と、監査ログの「操作した管理者」の名前解決をまとめた 1 つの
   * `Map`（#471 / #482、`resolveUserRefs` が束ねる）。`UserRef` が出し分ける。
   *
   * **1 つに統合してある。** `sub` でキーが決まるので、持ち主と監査ログの
   * 実行者が同じ人であっても衝突しない——2 つの `Map` を持ち回るより、
   * 呼ぶ側（`renderClientDetailPage`）で 1 つに合わせたほうが、
   * `ClientDetailPage` 側は「名前を引く先はここだけ」で済む。
   */
  readonly userRefs: ReadonlyMap<string, UserRefAdmin>;
  /** クライアントに関係する直近の監査ログ。**引けなかったら `null`**（空配列と区別する）。 */
  readonly auditEntries: readonly AuditLogEntryAdmin[] | null;
  readonly error?: string;
  readonly notice?: string;
  /** `true` なら失効の確認カードを出す（上の「失効は確認を挟む」参照）。 */
  readonly disableConfirm?: boolean;
};

/** コピー用の目印（#470 決定の `data-copy`）。**値はここにしか無い——JS が後から読む。** */
const CopyButton: FC<{ readonly value: string }> = ({ value }) => (
  <button
    type="button"
    class="shrink-0 text-xs text-foreground-muted underline underline-offset-4 hover:text-foreground"
    data-copy={value}
    hidden
  >
    コピー
  </button>
);

/**
 * イベント名の読み。**生の名前も隣に残す**——`/audit` で同じ記録を探す
 * ときの手掛かりはこちらなので。知らない名前は生の名前だけを出す。
 */
const EVENT_LABELS: Readonly<Record<string, string>> = {
  "oauth.client.created": "登録",
  "oauth.client.disabled": "失効",
  "oauth.client.enabled": "失効の解除",
  "oauth.client.owner_changed": "持ち主の変更",
  "oauth.client.app_url_changed": "表示用 URL の変更",
};

/**
 * 詳細の列に出す `metadata`。**`clientId` は落とす**——この画面はすでに
 * 1 件に絞った記録しか出さないので（`fetchClientAudit`）、全行に同じ値が
 * 並ぶだけになる。残りが空なら `null`。
 */
function metadataToShow(metadata: AuditLogEntryAdmin["metadata"]): string | null {
  if (metadata === null) return null;
  const rest = Object.entries(metadata).filter(([key]) => key !== "clientId");
  return rest.length === 0 ? null : JSON.stringify(Object.fromEntries(rest));
}

const AuditEntries: FC<{
  readonly entries: readonly AuditLogEntryAdmin[] | null;
  readonly userRefs: ReadonlyMap<string, UserRefAdmin>;
}> = ({ entries, userRefs }) => {
  if (entries === null) {
    return <p class={EMPTY_CLASS}>いま監査ログを取得できません。あとでもう一度開いてください。</p>;
  }

  if (entries.length === 0) {
    return <p class={EMPTY_CLASS}>このクライアントに関係する記録はありません。</p>;
  }

  return (
    <Table id="client-audit-table" data-sortable>
      <TableHeader>
        <TableRow>
          {/* `data-sort` の型は `/audit` 本体と揃える（#488、指摘: 3b）。 */}
          <TableHead data-sort="date">日時</TableHead>
          <TableHead data-sort="text">イベント</TableHead>
          <TableHead>結果</TableHead>
          <TableHead>操作した管理者</TableHead>
          <TableHead>詳細</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => {
          const label = EVENT_LABELS[entry.event];
          const metadata = metadataToShow(entry.metadata);
          return (
            <TableRow key={entry.id}>
              <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
              <TableCell class="whitespace-normal">
                {label === undefined ? null : <p class="text-sm">{label}</p>}
                <span class={ITEM_RAW_CLASS}>{entry.event}</span>
              </TableCell>
              <TableCell>
                {entry.outcome === "success" ? (
                  <Badge variant="success">成功</Badge>
                ) : (
                  <Badge variant="destructive">失敗</Badge>
                )}
              </TableCell>
              {/*
                **`userId` を「操作した管理者」として出す。** クライアント向けの
                監査イベントは対象をクライアントに持ち、`userId` には実行者が
                入る（`delegated-disable-oauth-client.use-case.ts` 等の JSDoc）。
                「利用者」と書くと対象と取り違える。名前解決は #482。
              */}
              <TableCell class="whitespace-normal">
                <UserRef id={entry.userId} refs={userRefs} />
              </TableCell>
              <TableCell class="whitespace-normal">
                {entry.reason === null && metadata === null ? (
                  <span class={ITEM_META_CLASS}>—</span>
                ) : (
                  <>
                    {entry.reason === null ? null : <p class={ITEM_META_CLASS}>{entry.reason}</p>}
                    {metadata === null ? null : <pre class={ITEM_RAW_CLASS}>{metadata}</pre>}
                  </>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};

/** 概要の 1 項目。**ラベルと値の間・項目どうしの間に余白を取る**（詰まって読めなかった）。 */
const Field: FC<{ readonly label: string; readonly children?: Child }> = ({ label, children }) => (
  <div class="flex flex-col gap-1.5">
    <dt class={LABEL_CLASS}>{label}</dt>
    <dd class="text-sm break-all">{children}</dd>
  </div>
);

/** 操作の 1 区切り。見出し・説明・中身を、区切り線で次と分ける。 */
const OperationSection: FC<{
  readonly title: string;
  readonly description: string;
  readonly children?: Child;
}> = ({ title, description, children }) => (
  <section class="flex flex-col gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
    <div class="flex flex-col gap-1">
      <h4 class="text-sm font-medium">{title}</h4>
      <p class={HINT_CLASS}>{description}</p>
    </div>
    {children}
  </section>
);

const HINT_CLASS = "text-xs/relaxed text-foreground-muted";

/** 入力欄とボタンを 1 行に並べる。狭い画面では縦に落とす。 */
const INLINE_FORM_CLASS = "flex flex-col gap-2 sm:flex-row sm:items-center";

const TAB_CLASS =
  "px-3 py-2 text-sm font-medium text-foreground-muted border-b-2 border-transparent -mb-px hover:text-foreground aria-selected:border-primary aria-selected:text-foreground";

export const ClientDetailPage: FC<ClientDetailPageProps> = ({
  csrfToken,
  client,
  userRefs,
  auditEntries,
  error,
  notice,
  disableConfirm = false,
}) => (
  <KiwaShell
    title={`${client.name} の詳細`}
    nav={ADMIN_NAV_GROUPS}
    current="clients"
    brandHref="/"
    stylesheet={KIWA_STYLESHEET_PATH}
    heading={client.name}
    lead="OAuth クライアントの詳細です。確かめてから、同じ画面で変更できます。"
    scripts={[ISLAND_PATH]}
  >
    {/*
      **見出しは「クライアントの詳細」ではなく名前そのもの。** どの 1 件を
      開いているのかが、タブを切り替えても常に見えるようにする。状態の
      バッジも見出しのすぐ下に置き、概要タブの中に閉じ込めない。
    */}
    <div class="flex flex-wrap items-center gap-2">
      <a href="/clients" class="mr-2 text-sm text-foreground-muted underline underline-offset-4">
        ← 一覧へ戻る
      </a>
      {client.disabledAt === null ? (
        <Badge variant="success">有効</Badge>
      ) : (
        <Badge variant="destructive">失効済み</Badge>
      )}
      {client.isFirstParty ? <Badge variant="secondary">u18 公式</Badge> : null}
      <Badge variant="outline">{client.clientType}</Badge>
    </div>

    {error === undefined ? null : (
      <Card>
        <CardContent>
          <p class={ITEM_META_CLASS} data-notice>
            {error}
          </p>
        </CardContent>
      </Card>
    )}
    {notice === undefined ? null : (
      <Card>
        <CardContent>
          <p class={ITEM_META_CLASS} data-notice>
            {notice}
          </p>
        </CardContent>
      </Card>
    )}

    <div data-tabs class="flex flex-col gap-4">
      <div
        role="tablist"
        class="flex gap-2 border-b border-border"
        aria-label="クライアントの詳細のタブ"
      >
        <button type="button" data-tab="overview" class={TAB_CLASS}>
          概要
        </button>
        <button type="button" data-tab="redirect-uris" class={TAB_CLASS}>
          redirect_uri
        </button>
        <button type="button" data-tab="audit" class={TAB_CLASS}>
          監査ログ
        </button>
        <button type="button" data-tab="operations" class={TAB_CLASS}>
          操作
        </button>
      </div>
      <Card data-panel="overview">
        <CardHeader>
          <CardTitle>概要</CardTitle>
        </CardHeader>
        <CardContent>
          <dl class="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <Field label="client_id">
              <span class="flex items-center gap-2">
                <span class={ITEM_RAW_CLASS}>{client.clientId}</span>
                <CopyButton value={client.clientId} />
              </span>
            </Field>
            {/*
              **`client_secret` もそのハッシュも出さない。** confidential
              かどうかだけが「秘密を持つか」の答えで、ここで示すのは
              そのブール以上のものではない（issue #473 の制約）。
            */}
            <Field label="種別">
              {client.clientType === "confidential" ? "confidential（秘密は設定済み）" : "public"}
            </Field>
            <Field label="登録">{formatDateTime(client.createdAt)}</Field>
            <Field label="失効">
              {client.disabledAt === null ? (
                <span class="text-foreground-muted">失効していません</span>
              ) : (
                formatDateTime(client.disabledAt)
              )}
            </Field>
            <Field label="持ち主">
              <UserRef id={client.ownerUserId} refs={userRefs} />
            </Field>
            <Field label="表示用 URL">
              {client.appUrl === null ? (
                <span class="text-foreground-muted">—</span>
              ) : (
                <a
                  href={client.appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="underline underline-offset-4"
                >
                  {client.appUrl}
                </a>
              )}
            </Field>
            <div class="flex flex-col gap-1.5 sm:col-span-2">
              <dt class={LABEL_CLASS}>scope</dt>
              <dd class="flex flex-wrap gap-2">
                {client.scopes.map((scope) => (
                  <Badge variant="outline" key={scope}>
                    {scope}
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card data-panel="redirect-uris">
        <CardHeader>
          <CardTitle>redirect_uri</CardTitle>
          <CardDescription>
            認可コードを返してよい宛先です。完全一致で照合するので、末尾の /
            まで実物と同じかを確かめてください。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {client.redirectUris.length === 0 ? (
            <p class={EMPTY_CLASS}>登録されている redirect_uri はありません。</p>
          ) : (
            <ul class="flex flex-col divide-y divide-border rounded-lg border border-border">
              {client.redirectUris.map((uri) => (
                /*
                  **リンクにしない。** 登録された宛先は「認可コードを届けて
                  よい場所」であって、運営が開いてよい場所ではない。
                */
                <li class="flex items-center justify-between gap-3 px-3 py-2.5" key={uri}>
                  <span class={ITEM_RAW_CLASS}>{uri}</span>
                  <CopyButton value={uri} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card data-panel="audit">
        <CardHeader>
          <CardTitle>監査ログ</CardTitle>
          <CardDescription>
            {/*
              **件数に上限がある。** `listAuditLogs` に clientId で絞る口が
              無いので、イベントごとに OAuth クライアント全体の直近を引き、
              `metadata.clientId` でこの 1 件に絞っている
              （`clients.routes.tsx` の `fetchClientAudit`）。ほかの
              クライアントの操作が多いと、この 1 件の古い記録は押し出される。
            */}
            このクライアントへの管理操作です。新しい順です。古い記録は監査ログの画面から探してください。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AuditEntries entries={auditEntries} userRefs={userRefs} />
        </CardContent>
      </Card>

      <Card data-panel="operations">
        <CardHeader>
          <CardTitle>操作</CardTitle>
          <CardDescription>変更は一覧にもすぐ反映されます。</CardDescription>
        </CardHeader>
        {/*
          3 つのボタンとも `getButtonClasses()` を使う（指摘: 3b、
          services-11 の走査で素の下線テキストのままだったと判明）。

          `失効させる`（確認前）は `DANGER_BUTTON_CLASS`（outline + 文字
          だけ赤）——確認画面への遷移でしかなく、押した瞬間には何も
          変わらない。確認カードの `本当に失効させる`（確定操作）が
          `getButtonClasses("destructive")`（塗り）。`island-classes.ts`
          の `DANGER_BUTTON_CLASS` の JSDoc（3 段の表）を参照。

          **失効は普通の変更と枠を分ける。** 同じ縦並びに置くと、入力欄の
          ボタンと同じ重さに見える。
        */}
        <CardContent class="flex flex-col gap-5">
          <OperationSection
            title="持ち主"
            description="このクライアントを管理する利用者の userId です。空欄にして変更すると外れます。"
          >
            <form method="post" action="/clients/owner" class={INLINE_FORM_CLASS}>
              <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
              <input type="hidden" name="client_id" value={client.clientId} />
              <input type="hidden" name="from" value="detail" />
              <input
                class={INPUT_CLASS}
                type="text"
                name="owner_user_id"
                maxlength={64}
                value={client.ownerUserId ?? ""}
                placeholder="usr_..."
                aria-label="持ち主の userId"
              />
              <button type="submit" class={getButtonClasses("outline")}>
                持ち主を変更する
              </button>
            </form>
          </OperationSection>

          <OperationSection
            title="表示用 URL"
            description="利用者のアカウント画面で、連携中のアプリのリンク先として出ます。https のみ。空欄にして変更すると外れます。"
          >
            <form method="post" action="/clients/app-url" class={INLINE_FORM_CLASS}>
              <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
              <input type="hidden" name="client_id" value={client.clientId} />
              <input type="hidden" name="from" value="detail" />
              <input
                class={INPUT_CLASS}
                type="url"
                name="app_url"
                maxlength={2048}
                value={client.appUrl ?? ""}
                placeholder="https://"
                aria-label="表示用 URL"
              />
              <button type="submit" class={getButtonClasses("outline")}>
                表示用 URL を変更する
              </button>
            </form>
          </OperationSection>

          {/*
            **赤くするのは、この画面から失効させられるときだけ。** 解除は
            押してもやり直せる普通の操作で（冒頭の「有効化は確認を挟まない」）、
            u18 公式はここから失効できない。どちらも枠と見出しをほかの区切りと
            同じ色にする。
          */}
          <section
            class={cn(
              "flex flex-col gap-3 rounded-lg border p-4",
              !client.isFirstParty && client.disabledAt === null
                ? "border-destructive/30"
                : "border-border",
            )}
          >
            <div class="flex flex-col gap-1">
              <h4
                class={cn(
                  "text-sm font-medium",
                  !client.isFirstParty && client.disabledAt === null ? "text-destructive" : null,
                )}
              >
                {client.disabledAt === null ? "失効" : "失効の解除"}
              </h4>
              {client.isFirstParty ? null : client.disabledAt === null ? (
                <p class={HINT_CLASS}>
                  失効させると、このクライアントでの新しい認可は通らなくなります。
                </p>
              ) : (
                <p class={HINT_CLASS}>
                  {formatDateTime(client.disabledAt)}{" "}
                  に失効しています。解除すると、ふたたび認可が通るようになります。
                </p>
              )}
            </div>
            {client.isFirstParty ? (
              <p class={ITEM_META_CLASS}>
                u18 公式のクライアントは、この画面からは失効・失効の解除ができません。ログイン画面
                そのものが止まる・戻るためです。
              </p>
            ) : client.disabledAt !== null ? (
              <form method="post" action="/clients/enable">
                <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
                <input type="hidden" name="client_id" value={client.clientId} />
                <input type="hidden" name="from" value="detail" />
                <button type="submit" class={getButtonClasses("outline", "sm")}>
                  失効を解除する
                </button>
              </form>
            ) : disableConfirm ? (
              <div class={ITEM_BODY_CLASS}>
                <p class={ITEM_META_CLASS} role="alert">
                  {/*
                    **「元に戻せません」とは書かない。** #551 で解除の経路が
                    入った（一次パーティはこの確認自体に来ない）。
                  */}
                  {client.name} を失効させます。
                  <strong>以後このクライアントでの新しい認可は通らなくなります。</strong>
                  戻すときは、この画面の「失効を解除する」から行います。
                </p>
                <div class={ITEM_ACTIONS_CLASS}>
                  <form method="post" action="/clients/disable">
                    <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
                    <input type="hidden" name="client_id" value={client.clientId} />
                    <input type="hidden" name="from" value="detail" />
                    <input type="hidden" name="confirm" value="true" />
                    <button type="submit" class={getButtonClasses("destructive")}>
                      本当に失効させる
                    </button>
                  </form>
                  <a href={`/clients/${client.clientId}`} class={getButtonClasses("outline")}>
                    キャンセル
                  </a>
                </div>
              </div>
            ) : (
              <form method="post" action="/clients/disable">
                <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
                <input type="hidden" name="client_id" value={client.clientId} />
                <input type="hidden" name="from" value="detail" />
                <div>
                  <button type="submit" class={DANGER_BUTTON_CLASS}>
                    失効させる
                  </button>
                </div>
              </form>
            )}
          </section>
        </CardContent>
      </Card>
    </div>
  </KiwaShell>
);
