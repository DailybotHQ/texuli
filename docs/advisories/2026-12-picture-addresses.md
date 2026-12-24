# Pictures of an untrusted blueprint can tell another site what a value is

**Status: draft. Not published, and the fix is not released.**

| | |
| --- | --- |
| Package | `@texuli/player` (npm) |
| Affected | `0.18.0`, confirmed. Earlier versions were not tested; treat them as affected |
| Fixed in | `0.18.1`, once it is released |
| Severity | Medium |
| CVE | None requested |

## What happens

A player shows a blueprint that somebody else wrote, such as an agent, in its
default `untrusted` tier. The blueprint can place a picture of any `https:`
site. The browser asks that site for the picture as soon as it paints, so the
request itself is a message.

1. **With no press.** A blueprint can bind a variable to a number or a
   true/false value that the host gives in `dataSources`, and show a picture
   only while that value is above a limit. The site that serves the picture
   learns the answer. Several pictures with different limits narrow the number
   down.
2. **After a press.** A blueprint can keep the address of a picture in a
   variable that a button changes. The site learns which button was pressed.

We saw both with the packed `@texuli/player@0.18.0` in Chromium and WebKit: with a value
of 70,000, the pictures for "over 40,000" and "over 60,000" were requested and
the one for "over 80,000" was not.

Text values of the host cannot be read this way, because a condition compares
numbers and true/false values only. No script runs, and the blueprint cannot
read other data of the page.

## Who is affected

A host that does all of this:

- shows blueprints it does not trust, in the `untrusted` tier;
- gives those blueprints private numbers or true/false values in
  `dataSources`, for the first case;
- has no Content Security Policy that limits `img-src` and `media-src`.

A host that shows only its own blueprints is not affected.

## What to do

Update to `0.18.1` once it is released. A picture of another site then waits
for a press when a value decides that it shows, or when its address is in a
variable.

Until then, either of these is enough for the first case:

- send a Content Security Policy with `img-src` and `media-src` that list only
  the sites you use (this also stops the second case);
- do not give private values to blueprints you do not trust.

## What the fix does not cover

- A blueprint can go to a different view for each answer, with a picture in
  each. The picture still loads, so the site can learn which answer was
  pressed, or whether a number that guards the step was above a limit.
- A condition could move a picture that loads lazily in or out of the visible
  part of the page. We have not measured whether that tells anything.
- A picture of the page's own site still loads under a condition. If one of
  your own addresses does something when it is requested, a blueprint can make
  the browser request it.
- After a press, the site learns that somebody pressed and which of its
  pictures were on screen.
- A link still goes where the blueprint says, once a person presses it. A value
  can decide which link shows, so a press on it can tell the site what that
  value is. This includes the links in the text of a chat message kept in a
  variable, which we tested. Such a message loads no picture, and a blueprint of
  this version cannot join a value of the host to an address.

`addressOrigins` closes the first and the third: every picture of a site that is
not in the list waits, your own site included. With an empty list, nothing loads
by itself except pictures inside the document. A Content Security Policy is
still the strongest protection.
