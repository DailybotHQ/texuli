# Pictures and chart colors of an untrusted blueprint can tell another site what a value is

**Status: draft. Not published, and the fix is not released.**

| | |
| --- | --- |
| Packages | `@texuli/player` (pictures) and `@texuli/charts` (colors), npm |
| Affected | `0.18.0`, confirmed. Earlier versions were not tested; treat them as affected |
| Fixed in | `0.18.1` of both packages, once it is released |
| Severity | Medium |
| CVE | None requested |

## What happens

A player shows a blueprint that somebody else wrote, such as an agent, in its
default `untrusted` tier. The blueprint can make the browser ask another site
for something, and can make that depend on a value of the page. The request
itself is then a message to that site.

1. **A picture, with no press.** A blueprint can bind a variable to a number or
   a true/false value that the host gives in `dataSources`, and show a picture
   only while a condition on that value holds. The site that serves the picture
   learns the answer. Several conditions narrow a number down.
2. **A picture, after a press.** A blueprint can keep the address of a picture in
   a variable that a button changes. The site learns which button was pressed.
3. **A chart color.** Line, area, bar, stacked bar, combo, cartesian, scatter and
   bubble charts wrote the color of a series or a point as the blueprint gave
   it, and a color could name an address. A chart under a condition could
   therefore tell the same answer as a picture.

We saw this with `0.18.0`:

| | Chromium | WebKit |
| --- | --- | --- |
| Pictures | Requested as soon as they show | Requested as soon as they show |
| Colors of the marks of a chart | Requested as soon as the chart shows | Not requested |
| Color in the tooltip of a chart | Requested when a person points at the chart | Requested when a person points at the chart |

Firefox was not tested.

A condition compares numbers and true/false values only, so it does not read a
text of the host. No script runs, and the blueprint cannot read other data of
the page.

## Who is affected

A host that does all of this:

- shows blueprints it does not trust, in the `untrusted` tier;
- gives those blueprints private numbers or true/false values in
  `dataSources` (this is not needed for the second case);
- has no Content Security Policy that keeps `img-src` to sites it trusts.

A host that shows only its own blueprints is not affected. A host that uses
`@texuli/charts` without the player is affected only if it passes colors that
somebody else wrote.

## What to do

Update `@texuli/player` and `@texuli/charts` to `0.18.1` once it is released.

- A picture of another site waits for a press when a condition or a bound prop
  decides that it shows, or when its address is in a variable.
- A value of the host that changes the zoom of a timeline or the view of a
  calendar no longer runs the actions of the blueprint for that control. A
  person's change still does.
- A chart ignores a color that uses any function other than the color functions,
  `var()` and simple arithmetic such as `calc()`, or that holds characters a
  color does not need. It then uses a color of the theme. This holds in every
  tier. A gradient or a pattern of your own page, written as `url(#name)`, still
  works.

Until then, either of these is enough for the first and the third case:

- send a Content Security Policy whose `img-src` lists only the sites you use.
  In our tests this stopped the chart requests in Chromium and WebKit. A policy
  that allows every site (`*` or `https:`) does not. Without `img-src`, the
  browser uses `default-src`. Limit `media-src` in the same way for video and
  audio. This also stops the second case;
- do not give private values to blueprints you do not trust.

## What the fix does not cover

- A blueprint can go to a different view for each answer, with a picture in
  each. That picture loads by itself, so the site can learn what a person chose,
  or whether a value that guards the step passed its condition.
- After a press, the site learns that somebody pressed and which of its pictures
  were on screen. The player remembers those addresses until it is removed. If a
  value hides one and shows it again, it loads with no new press.
- A condition could move a picture that loads lazily in or out of the visible
  part of the page. We have not measured whether that tells anything.
- A picture of the page's own site still loads under a condition. If one of
  your own addresses does something when it is requested, a blueprint can make
  the browser request it.
- A document or a canvas that your page paints through `documentHost` or
  `canvasHost`, and a deck through `deckHost`, is painted by that host. The
  player does not hold its pictures, and `addressOrigins` does not apply to
  them.
- A link still goes where the blueprint says, once a person presses it. A value
  can decide which link shows, so a press on it can tell the site what that
  value is. This includes the links in the text of a chat message kept in a
  variable.

`addressOrigins` lists the sites whose pictures load by themselves. Every other
picture that the player paints then waits, your own site's included. Pictures
that are part of the blueprint as data, and those the host gives through `$data`
or `$source`, still show. The list closes the first and the fourth point above,
but not pictures painted by a document, canvas or deck host. A Content Security
Policy is still the strongest protection.
