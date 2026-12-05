import type { OAuthClientSummary, UserRefAdmin } from "@u18/contracts";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  KiwaShell,
  Separator,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
  getButtonClasses,
} from "@u18/web-ui/kiwa";
import {
  EMPTY_CLASS,
  FIELD_CLASS,
  INPUT_CLASS,
  ITEM_BODY_CLASS,
  ITEM_META_CLASS,
  ITEM_RAW_CLASS,
  ITEM_TITLE_CLASS,
  LABEL_CLASS,
} from "@u18/web-ui/kiwa/island-classes";
import type { FC } from "hono/jsx";
import { CSRF_FIELD_NAME } from "../csrf";
import { ADMIN_NAV_GROUPS } from "./nav";
import { ISLAND_PATH, KIWA_STYLESHEET_PATH } from "./asset-paths";
import { formatDateTime } from "./format";
import { UserRef } from "./user-ref";

/**
 * OAuth クライアントの管理（`admin.under18.dev/clients`、#308 / #333 / #390
 * 決定 16 ③ 段取り 3）。
 *
 * **`/account/admin/clients`（dashboard-worker、d5 が作ったもの、#380）から
 * 移した。** 画面の中身（一覧・登録）はそのまま持ってきている。
 * 変わったのは呼び方（セッション Cookie 経由の UseCase →
 * `IdentityAdminDelegatedRPC` 経由）と置き場所だけ。
 *
 * ## 行内の操作はこの画面から消した（#508）
 *
 * 運用者の指示（#481、カード一覧について。`/clients` にも同じ形が残って
 * いた）: 一覧からは 1 枚（1 件）ずつ操作できなくていい、詳細ページから
 * やる。**持ち主の変更・表示用 URL の変更・失効は `/clients/:clientId`
 * （#473）へ寄せた。** `POST /clients/owner` / `/clients/app-url` /
 * `/clients/disable` のルート自体は消していない——詳細ページが使う
 * （`cameFromDetail` で戻り先を振り分ける。本体は `clients.routes.tsx`）。
 *
 * **一次パーティは失効できない、という注記（旧: 一次パーティは押す前に
 * 分かる）も詳細側へ移した。** 失効ボタン自体が無い画面に、失効できない
 * 理由を書く意味が無いため。
 *
 * ## 登録の本体は JS を 1 行も要求しない（移行元と同じ理由）
 *
 * 登録は**ただの form POST** である。**#470 でアイランドを読むように
 * なったが、どれも後付けの便利さ（絞り込み・コピー）でしかない**
 * ——登録の成否には関わらない。`client_secret` が 1 度しか返らないことと
 * 直結する判断はそのまま: JS の有無で出し分けると、**登録だけ済んで秘密を
 * 受け取れない**利用者が出る。秘密はサーバーが描き、ブラウザは表示する
 * だけ。
 *
 * コピーボタンはアイランドが有効化するだけ。**値そのものはサーバーが
 * 描き、アイランドには持たせない。**
 *
 * ## `client_secret` を URL に載せない（移行元と同じ理由）
 *
 * 登録は POST の応答をそのまま描く（PRG を挟まない）。リダイレクトすると
 * 秘密を次の GET へ運ぶ必要があり、クエリにもパスにも Cookie にも
 * 置きたくない。**再読み込みで再送される。** `client_id` は自動生成
 * （#408）なので「2 件目は `conflict` になる」とは言えないが、対策は
 * 入れていない —— 登録は運営だけが叩く稀な操作で、重複に気づいたら片方を
 * 失効させれば済むため、新しい状態保持の仕組みを足すほどの見合いが無い
 * （delegated 契約側の JSDoc も参照）。
 *
 * ## `isAdmin` の出し分けは無い（移行元との違い）
 *
 * dashboard-worker 版は「管理者でない利用者」と同じ Worker で同居するので
 * `isAdmin` と `AdminNotFoundPage` を持っていた。admin-worker は承認済みの
 * 運営だけが `app.ts` のガードを通って辿り着く別アプリなので、ここへ来る
 * 時点で全員が運営である（`nfc-page.tsx` と同じ判断）。
 *
 * ## 絞り込み・並べ替え・コピーは `admin-island.ts` が付ける（#470）
 *
 * `client_id` / `client_secret` にコピーボタンを添える。**`client_secret`
 * の値自体はサーバーが描く。** JS はボタンを有効化するだけで、値を
 * アイランドに持たせない（冒頭の「コピーボタンを後から足すならアイランドで
 * よい。値そのものをアイランドに描かせないこと」のとおり）。
 *
 * ## 一覧は表で、1 件 1 行（`/users`・`/nfc` と同じ形）
 *
 * かつては `<ul>` に 1 件 7 行（scope・redirect_uri・表示用 URL まで）を
 * 縦に積んでいて、件と件の境目が読めなかった。**一覧で要るのは「どれを
 * 開くか」を決める材料だけ**なので、名前・client_id・種別・状態・持ち主・
 * 登録日に絞った。scope と redirect_uri は詳細（`/clients/:clientId`）の
 * タブにある。
 *
 * ## 登録フォームは畳んでおく
 *
 * 登録は運営だけが稀に叩く操作で、画面に来る用件の大半は「探して開く」
 * である。上に開いたままのフォームが一覧を画面の下半分へ押し出していた
 * ので、`<details>` に畳んだ（JS 無しで開閉できる）。**登録に失敗して
 * 戻ってきたときは開いて出す**——閉じていると、何を直せばよいのかを
 * 探すところから始まる。
 */

export type CreatedClient = {
  readonly client: OAuthClientSummary;
  readonly clientSecret: string | null;
};

export type ClientsPageProps = {
  readonly csrfToken: string;
  readonly clients: readonly OAuthClientSummary[];
  /** 持ち主の名前解決（#482、`resolveUserRefs` が束ねる）。`UserRef` が出し分ける。 */
  readonly ownerRefs: ReadonlyMap<string, UserRefAdmin>;
  /** 直前の登録。**この応答にしか無い** `client_secret` を持つ。 */
  readonly created?: CreatedClient;
  /** 直前の操作が失敗したときの、人が読む 1 文。 */
  readonly error?: string;
  /** 直前の失効が成功したときの 1 文。 */
  readonly notice?: string;
  /**
   * 直前の**登録**が失敗したか。立っていれば登録フォームを開いて出す。
   * `error` だけで決めないのは、登録以外の操作の失敗でも `error` が立つため。
   */
  readonly registerFailed?: boolean;
};

/**
 * 1 度しか表示されない `client_secret`（移行元と同じ理由）。
 *
 * ## 操作の成否と、控えの成否を分けて言う
 *
 * 見出しは**先に「登録しました」と言い切る。** `client_id` は自動生成
 * なので、秘密を取り損ねた人が「失敗したのでもう一度」と押すと、
 * **`conflict` にはならず、別の `client_id` でもう 1 本登録される。**
 * 気づかないと、同じ用途のクライアントが 2 つ残ったまま運用されることに
 * なる。作成は済んでいる、という事実を最初に伝えるのは、この「気づかれない
 * 重複」を減らすためでもある。
 *
 * ## 空欄を出さない
 *
 * `clientSecret` が null（public クライアント）のときは**枠ごと出さない。**
 * 「二度と表示されません」と書いた枠に空欄があると、取り損ねたと読める。
 */
const SecretOnce: FC<{ readonly created: CreatedClient }> = ({ created }) => (
  <Card>
    <CardHeader>
      <CardTitle>「{created.client.name}」を登録しました</CardTitle>
    </CardHeader>
    <CardContent>
      {created.clientSecret === null ? (
        <p class={ITEM_META_CLASS}>
          public クライアントなので client_secret はありません。認可コードの交換には PKCE
          を使ってください。
        </p>
      ) : (
        <div class={ITEM_BODY_CLASS}>
          <p class={ITEM_META_CLASS}>
            <strong>client_secret はこの画面にしか表示されません。</strong>
            いま控えてください。保存されているのはハッシュだけなので、u18
            の側から読み出すことはできません。
          </p>
          {/*
            **`<input readonly>` で出す。** `<code>` だと選択しづらく、
            JS 無しでは全選択する手段が無い。値はサーバーが描いており、
            ここに JS は関わらない。
          */}
          <label class={FIELD_CLASS}>
            <span class={LABEL_CLASS}>client_secret</span>
            <div class="flex items-center gap-2">
              <input class={INPUT_CLASS} type="text" readonly value={created.clientSecret} />
              <button
                type="button"
                class="shrink-0 text-sm text-foreground underline underline-offset-4"
                data-copy={created.clientSecret}
                hidden
              >
                コピー
              </button>
            </div>
          </label>
          <p class={ITEM_META_CLASS}>
            控えそこねた場合は、このクライアントを失効させて別の client_id で登録し直してください。
          </p>
        </div>
      )}
      <Separator />
      <div class="flex items-center gap-2">
        <p class={ITEM_RAW_CLASS}>client_id: {created.client.clientId}</p>
        <button
          type="button"
          class="shrink-0 text-xs text-foreground underline underline-offset-4"
          data-copy={created.client.clientId}
          hidden
        >
          コピー
        </button>
      </div>
    </CardContent>
  </Card>
);

/** コピーボタン。**値はサーバーが描き、JS はボタンを有効化するだけ**（#470）。 */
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
 * 1 行ぶん。**操作は持たない**（#508）——持ち主・表示用 URL・失効は詳細へ。
 *
 * **redirect_uri・scope・表示用 URL は一覧に出さない**（冒頭の「一覧は表で、
 * 1 件 1 行」）。どれも詳細のタブで読める。
 */
const ClientRow: FC<{
  readonly client: OAuthClientSummary;
  readonly ownerRefs: ReadonlyMap<string, UserRefAdmin>;
}> = ({ client, ownerRefs }) => (
  <TableRow>
    <TableCell class="whitespace-normal">
      <div class={ITEM_TITLE_CLASS}>
        {/*
          **行から詳細（`/clients/:clientId`、#473）へ入る導線（#502）。**
          `/users`（#455）・`/nfc`（#481）と同じ規則——人がその行を見分ける
          のに使う表示名をリンクにし、`client_id` は隣の列で読む・コピーする
          場所のまま動かさない。
        */}
        <a
          href={`/clients/${encodeURIComponent(client.clientId)}`}
          class="underline underline-offset-4"
        >
          {client.name}
        </a>
        {client.isFirstParty ? <Badge variant="secondary">u18 公式</Badge> : null}
      </div>
    </TableCell>
    <TableCell class="whitespace-normal">
      <div class="flex items-center gap-2">
        <span class={ITEM_RAW_CLASS}>{client.clientId}</span>
        <CopyButton value={client.clientId} />
      </div>
    </TableCell>
    <TableCell>
      {client.clientType === "public" ? (
        <Badge variant="outline">public</Badge>
      ) : (
        <span class={ITEM_META_CLASS}>confidential</span>
      )}
    </TableCell>
    <TableCell>
      {client.disabledAt === null ? (
        <Badge variant="success">有効</Badge>
      ) : (
        <Badge variant="destructive">失効済み</Badge>
      )}
    </TableCell>
    {/*
      **持ち主も名前で出す（#482）。** 詳細だけ名前で一覧が生の ID だと、
      同じ画面の 2 つの表示が食い違う。`resolveUserRefs` はまとめ引きなので、
      行数が増えても Service Binding の往復は増えない（`user-refs.ts` の冒頭）。
    */}
    <TableCell class="whitespace-normal">
      <UserRef id={client.ownerUserId} refs={ownerRefs} />
    </TableCell>
    <TableCell>{formatDateTime(client.createdAt)}</TableCell>
  </TableRow>
);

/** 欄の下に添える補足。ラベルに括弧で詰め込むと、どれが名前か読めなくなる。 */
const HINT_CLASS = "text-xs/relaxed text-foreground-muted";

/** 種別のラジオ 1 つぶん。**選んだものが枠ごと色で分かる**（`has-checked`）。 */
const ClientTypeOption: FC<{
  readonly value: "confidential" | "public";
  readonly title: string;
  readonly description: string;
}> = ({ value, title, description }) => (
  <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-background-subtle has-checked:border-primary has-checked:bg-primary-soft">
    <input type="radio" name="client_type" value={value} required class="mt-1" />
    <span class="flex flex-col gap-0.5">
      <span class="text-sm font-medium">{title}</span>
      <span class={HINT_CLASS}>{description}</span>
    </span>
  </label>
);

const RegisterForm: FC<{ readonly csrfToken: string }> = ({ csrfToken }) => (
  <form method="post" action="/clients" class="flex flex-col gap-5">
    <input type="hidden" name={CSRF_FIELD_NAME} value={csrfToken} />
    <label class={FIELD_CLASS}>
      <span class={LABEL_CLASS}>表示名</span>
      <input class={INPUT_CLASS} type="text" name="name" required maxlength={255} />
      <span class={HINT_CLASS}>同意画面で利用者に見える名前です。</span>
    </label>
    <fieldset class={FIELD_CLASS}>
      <legend class={cn(LABEL_CLASS, "mb-1.5")}>種別</legend>
      {/*
        **既定を confidential にしない。** 取り違えると、秘密を
        持てない SPA に秘密が発行される。選ばせる。
      */}
      <div class="grid gap-2 sm:grid-cols-2">
        <ClientTypeOption
          value="confidential"
          title="confidential"
          description="サーバー側で client_secret を保管できるアプリ。"
        />
        <ClientTypeOption
          value="public"
          title="public"
          description="SPA やネイティブアプリ。秘密を持たず PKCE を使う。"
        />
      </div>
    </fieldset>
    <label class={FIELD_CLASS}>
      <span class={LABEL_CLASS}>Redirect URI</span>
      {/*
        **完全一致で照合される。** 末尾のスラッシュ 1 つで認可が
        通らなくなるので、登録した実物をそのまま書く。
      */}
      <textarea
        class={cn(INPUT_CLASS, "h-auto min-h-20 py-2 font-mono text-xs")}
        name="redirect_uris"
        rows={3}
        required
      />
      <span class={HINT_CLASS}>
        1 行に 1 つ。完全一致で照合するので、末尾の / まで実物どおりに書いてください。
      </span>
    </label>
    <div class="grid gap-5 sm:grid-cols-2">
      <label class={FIELD_CLASS}>
        <span class={LABEL_CLASS}>scope</span>
        <input
          class={INPUT_CLASS}
          type="text"
          name="scopes"
          maxlength={255}
          placeholder="openid profile email"
        />
        <span class={HINT_CLASS}>空欄なら openid profile email。</span>
      </label>
      <label class={FIELD_CLASS}>
        <span class={LABEL_CLASS}>ロゴの URL</span>
        <input
          class={INPUT_CLASS}
          type="url"
          name="logo_url"
          maxlength={2048}
          placeholder="https://"
        />
        <span class={HINT_CLASS}>省略可。https のみ。</span>
      </label>
    </div>
    {/*
      **`is_first_party` の欄は無い。** 契約の入力に項目が無く、
      ここから同意画面の省略は取れない。一次パーティの登録は
      `scripts/oauth-client.mjs --first-party` だけに残っている。
    */}
    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <p class={HINT_CLASS}>
        ここから登録したクライアントでは、利用者に必ず同意画面が表示されます。
      </p>
      <button type="submit" class={getButtonClasses("default")}>
        登録する
      </button>
    </div>
  </form>
);

export const ClientsPage: FC<ClientsPageProps> = ({
  csrfToken,
  clients,
  ownerRefs,
  created,
  error,
  notice,
  registerFailed = false,
}) => {
  const disabledCount = clients.filter((client) => client.disabledAt !== null).length;
  return (
    <KiwaShell
      title="OAuth クライアント"
      nav={ADMIN_NAV_GROUPS}
      current="clients"
      brandHref="/"
      stylesheet={KIWA_STYLESHEET_PATH}
      heading="OAuth クライアント"
      lead="名前を押すと詳細が開きます。持ち主・表示用 URL の変更と失効は詳細から行います。"
      scripts={[ISLAND_PATH]}
    >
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
      {created === undefined ? null : <SecretOnce created={created} />}

      <Card>
        {/*
          **畳んで置く**（冒頭の「登録フォームは畳んでおく」）。失敗して
          戻ってきたときだけ開く。
        */}
        <details class="group" open={registerFailed}>
          <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-6 [&::-webkit-details-marker]:hidden">
            <span class="flex flex-col gap-1">
              <span class="font-medium leading-none">新しいクライアントを登録する</span>
              <span class="text-sm text-foreground-muted">
                登録すると client_id が自動で作られます。
              </span>
            </span>
            <span class={cn(getButtonClasses("outline", "sm"), "group-open:hidden")}>開く</span>
            <span class={cn(getButtonClasses("outline", "sm"), "hidden group-open:inline-flex")}>
              閉じる
            </span>
          </summary>
          <div class="mt-6 border-t border-border px-6 pt-6">
            <RegisterForm csrfToken={csrfToken} />
          </div>
        </details>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>登録済みのクライアント</CardTitle>
          <CardDescription>
            {`${clients.length} 件${disabledCount === 0 ? "" : `（うち失効済み ${disabledCount} 件）`}。見出しを押すと並べ替えられます。`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {clients.length === 0 ? (
            <p class={EMPTY_CLASS}>まだ登録されていません。</p>
          ) : (
            <div class="flex flex-col gap-3">
              <input
                class={INPUT_CLASS}
                type="search"
                data-filter="clients-table"
                placeholder="この一覧から絞り込み"
                aria-label="クライアントの一覧を絞り込む"
                hidden
              />
              <Table id="clients-table" data-sortable>
                <TableHeader>
                  <TableRow>
                    <TableHead data-sort="text">クライアント</TableHead>
                    <TableHead data-sort="text">client_id</TableHead>
                    <TableHead data-sort="text">種別</TableHead>
                    <TableHead data-sort="text">状態</TableHead>
                    <TableHead data-sort="text">持ち主</TableHead>
                    <TableHead data-sort="date">登録</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clients.map((client) => (
                    <ClientRow client={client} ownerRefs={ownerRefs} />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </KiwaShell>
  );
};
