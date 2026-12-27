# Dialfar CLI

[![npm](https://img.shields.io/npm/v/@dialfar/cli?label=npm)](https://www.npmjs.com/package/@dialfar/cli)
[![license](https://img.shields.io/npm/l/@dialfar/cli)](./LICENSE)
[![docs](https://img.shields.io/badge/docs-docs.dialfar.com%2Fcli-blue)](https://docs.dialfar.com/cli)

The `dialfar` command puts the [Dialfar](https://dialfar.com) API in your terminal. Look up what a call to any number costs, find the number a bank or an airline publishes for callers abroad, and read your Dialfar account. Every endpoint is a `noun:verb` command.

## Install

```bash
npm install -g @dialfar/cli
# or without installing
npx @dialfar/cli --help
```

It needs Node.js 22 or later and a Dialfar account with a confirmed email address. The API is free; you pay for calls only.

## Sign in

```bash
dialfar auth:login
```

This opens dialfar.com in your browser. You approve once, and the key it creates reaches the CLI over a local port and is saved in `~/.dialfar/config.json`, readable by you only. `--scope read` asks for a key that can't save anything, and `--no-open` prints the address instead.

The CLI also takes a key you created yourself. The first one it finds wins.

```bash
dialfar balance:get --api-key df_...   # for one command
export DIALFAR_API_KEY=df_...          # in the environment, for CI
dialfar auth:set --key df_...          # saved on this computer
```

`auth:check` verifies the key and says where it came from. `auth:logout` deletes it from this computer; revoke it in **Settings** on dialfar.com.

## Use

```bash
dialfar numbers:lookup --number "+44 20 7946 0958"
dialfar countries:get japan
dialfar support-numbers:search --query HSBC --country GB
dialfar balance:get --number "+44 20 7946 0958"
dialfar calls:list --limit 5 --table
dialfar contacts:save --phone "+43 1 234567" --name "Hotel Vienna" --tags travel,hotel
dialfar estimates:create --json '{"calls":[{"countryOrNumber":"Germany","lineType":"landline","minutes":20}]}'
```

- Answers are JSON on stdout, indented on a terminal and compact in a pipe. `--table` prints lists as a table.
- Errors are the API's `{ "error": { "code", "message" } }` on stderr. Exit code 1 is an API error and 2 a usage error.
- A body can come from flags, from `--json '{...}'`, or from stdin with `--json -`.

The CLI does not place calls. A call starts when a person presses **Call**. The `callUrl` of a number lookup opens Dialfar's dial pad with the number filled in. Dialfar can't call emergency numbers.

## Commands

| Group | Commands |
| --- | --- |
| `numbers` | `lookup` |
| `countries` | `list`, `get` |
| `estimates` | `create` |
| `support-numbers` | `search` |
| `balance` | `get` |
| `calls` | `list`, `get`, `transcript` |
| `contacts` | `list`, `save` |
| `call-lists` | `list`, `get`, `create` |
| `phone-numbers` | `list`, `available` |
| `messages` | `list` |
| `auth` | `login`, `set`, `check`, `logout` |
| `mcp` | `config` |

`dialfar <command> --help` lists a command's flags.

## MCP

`mcp:config` prints the settings for the [Dialfar MCP server](https://github.com/Dialfar/dialfar-mcp), with your key filled in.

```bash
dialfar mcp:config                   # the command for Claude Code
dialfar mcp:config --client cursor   # or vscode, generic
```

## Links

- [Documentation](https://docs.dialfar.com/cli)
- [OpenAPI document](https://dialfar.com/api/v1/openapi.json)
- [TypeScript SDK](https://github.com/Dialfar/sdk) and [Python SDK](https://github.com/Dialfar/sdk-python)
- Support at [support@dialfar.com](mailto:support@dialfar.com)

## Licence

[MIT](./LICENSE)
