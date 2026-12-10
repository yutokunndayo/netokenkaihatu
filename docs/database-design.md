# Supabaseデータベース設計 v1

## 目的

MVPでは、アカウント、学習進捗、利用セッション別VM、許可済みコマンドの実行履歴を安全に管理します。レッスン本文と正解コマンドの定義はGit管理のJSONに残し、ユーザーごとに変化する状態だけをSupabaseへ保存します。

## 認証方式

MVPではSupabase Authの「メールアドレス＋パスワード」を採用します。

- 新規登録時はメールアドレス確認を行う
- 通常ログインでは認証メールを送信しない
- パスワードを忘れた場合だけ再設定メールを送る
- マジックリンクとメールOTPは初期リリースに含めない
- 本番公開前に独自SMTPを設定する

Supabase標準メール配信は開発確認用として扱い、登録確認やパスワード再設定の本番配信には使用しません。

## データの境界

| データ | 保存先 | 理由 |
|---|---|---|
| メールアドレス・ログイン情報 | Supabase Auth | 認証基盤に任せる |
| 表示名 | `profiles` | アプリ表示用 |
| レッスン本文・ヒント | Git上のJSON | レビューとバージョン管理が容易 |
| 進捗・XP | `lesson_progress` | 利用者ごとに永続化 |
| 学習中セッション | `learning_sessions` | VM割り当ての起点 |
| 共有／専用PC | `lab_hosts` | 実行ホストを交換可能にする |
| Ubuntu VM | `vm_instances` | ホストとVM状態を管理 |
| 一時的なVM占有 | `vm_allocations` | 二重割り当てを防ぐ |
| 操作要求 | `command_jobs` | 生コマンドではなく`action_id`で実行 |
| 実行結果 | `command_results` | 出力・終了コード・実行時間を分離 |
| SSH秘密鍵・パスワード | Supabase Vaultまたはワーカー側 | 通常テーブルとブラウザへ出さない |

## 関係

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : has
    AUTH_USERS ||--o{ LESSON_PROGRESS : owns
    AUTH_USERS ||--o{ LEARNING_SESSIONS : starts
    AUTH_USERS o|--o{ LAB_HOSTS : owns_personal
    LAB_HOSTS ||--o{ VM_INSTANCES : runs
    LEARNING_SESSIONS ||--o| VM_ALLOCATIONS : receives
    VM_INSTANCES ||--o{ VM_ALLOCATIONS : assigned_as
    VM_ALLOCATIONS ||--o{ COMMAND_JOBS : executes
    COMMAND_JOBS ||--o| COMMAND_RESULTS : produces
```

## 更新権限

| テーブル | ブラウザ | Express API／管理処理 |
|---|---|---|
| `profiles` | 自分の行を参照、表示名のみ変更 | 全操作 |
| `lesson_progress` | 自分の行を参照のみ | 更新可能 |
| `learning_sessions` | 自分の行を参照のみ | 作成・終了 |
| `lab_hosts` | 直接アクセス不可 | 管理可能 |
| `vm_instances` | 直接アクセス不可 | 管理可能 |
| `vm_allocations` | 自分の割り当てを参照のみ | 割り当て・解放 |
| `command_jobs` | 自分のジョブを参照のみ | 検証後に作成・更新 |
| `command_results` | 自分の結果を参照のみ | 作成 |

進捗やXPをブラウザから直接更新できないため、開発者ツールで値を書き換えてもDBには反映されません。全公開テーブルでRLSを有効にし、未ログイン利用者には権限を付与しません。

## VM割り当て

`claim_vm_for_session` RPCは、次の処理を1トランザクションで行います。

1. `starting`状態の学習セッションをロックする
2. 利用者所有の専用ホストを優先して空きVMを探す
3. 専用VMがなければ共有VMプールから選ぶ
4. `FOR UPDATE SKIP LOCKED`で同じVMを他の要求から除外する
5. VMを`allocating`へ変更する
6. `vm_allocations`を作成する

部分ユニークインデックスでも、1台のVMまたは1つの学習セッションに複数の有効な割り当てを作れないようにします。RPCはブラウザから実行できず、Express APIが保持するSupabase Secret Keyだけに実行権限を与えます。

## コマンド実行

ブラウザから入力された文字列は、そのままSSHへ渡しません。

1. Express APIがログインユーザーと現在のステップを確認する
2. 入力内容がレッスンJSONの期待値と一致するか検証する
3. DBへ`action_id`を持つ`command_jobs`を作成する
4. SSHワーカーが自分のコード内の許可リストから実コマンドへ変換する
5. 結果を最大64KiBずつに制限して`command_results`へ保存する

`command_jobs`には監査用の入力を最大512バイトまで保存します。SSH秘密情報や実行用の秘密キーは保存しません。

## シークレット管理

- `vm_instances.credential_ref`には秘密そのものではなく参照名だけを保存する
- 秘密鍵またはパスワードはSupabase Vault、もしくはSSHワーカーの秘密領域へ置く
- `vault.decrypted_secrets`をブラウザや通常の認証ユーザーへ公開しない
- Supabase Secret KeyはVercelのサーバー環境だけへ設定する
- SSHワーカーはSupabase Secret Keyを持たず、専用のワーカー認証でExpress APIへ接続する

## 未決定事項

- コマンド入力・出力を保持する期間
- 退会時に監査ログを即時削除するか匿名化するか
- Supabaseプロジェクトのリージョン
- 管理画面と管理者権限の詳細

## 適用手順

Supabaseプロジェクト作成後、次のマイグレーションを適用します。

```text
supabase/migrations/202612100001_initial_schema.sql
```

適用前に開発用Supabaseプロジェクトで、新規登録トリガー、RLSの許可・拒否、VM二重割り当て、出力サイズ制限をテストします。本番プロジェクトへ直接適用しません。
