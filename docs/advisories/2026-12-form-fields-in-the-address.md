# A form sent before its script is there puts its fields into the address of the page

**Status: published with `0.18.1`, the release that has the fix.**

| | |
| --- | --- |
| Packages | `texuli` (`Form`) and `@texuli/forms` (`SchemaForm`), npm |
| Affected | `texuli` since the preview `0.1.0-next.1` and since `0.2.0`; `@texuli/forms` since its first version, `0.8.0`; both up to and including `0.18.0` |
| Fixed in | `0.18.1` of both packages |
| Severity | Medium |
| CVE | None requested |

## What happens

`Form` and `SchemaForm` printed a `<form>` without a `method`. A browser sends
such a form with `GET`. When a person sends it before its script has loaded, or
after the script failed to load, the browser loads the page again with every
named field in its address, a password included. From there the values can reach
the browser history and the log of the server.

## Who is affected

Only pages that render these forms on a server or at build time. Where a form
exists only once its script runs, nothing is sent.

The other forms of Texuli had no `method` either, but they have no named fields
of their own: there the page only loaded again.

## What to do

Update `texuli` and `@texuli/forms` to `0.18.1`. The forms now print
`method="dialog"`, which sends nothing.

Until you can update, set `method="post"` on each of these forms.

Look for the names of your fields in the addresses of your server log. Change
the passwords that are there, and delete those lines.

If you count on the browser to send a form without a script, for example a
search, set `method="get"` on it: it then works as before.
