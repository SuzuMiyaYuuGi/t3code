# Message composer

Messages can contain up to 120,000 characters. If a draft is longer, T3 Code keeps it in the
composer and shows how many characters need to be removed. Shorten the draft or split it into
multiple messages, then send again in the same thread.

## Prompt suggestions

After a completed turn, T3 Code can show a subtle suggested next prompt in an empty composer.
Press **Tab** or **Right Arrow**, or select **Tab to use**, to place it in the composer. The
suggestion is never sent automatically, and typing your own prompt dismisses it for that turn.

Prompt suggestions work with every configured provider supported by T3 Code. Generation uses the
model selected in **Settings → General → Text generation model** and makes one additional
background AI request for each eligible completed turn. Turn the feature off under **Settings →
General → Prompt suggestions** if you do not want those requests.
