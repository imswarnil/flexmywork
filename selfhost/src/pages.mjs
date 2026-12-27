// The two pages this server draws itself: sign in, and "that link is not complete". No script, no inline style, and
// everything that came from outside is escaped.
const safe = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const frame = (title, inside) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${safe(title)}</title>
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/selfhost/signin.css">
</head>
<body>
<main>
${inside}
</main>
</body>
</html>
`;
const field = (label, name, more) => `<label for="${name}">${label}</label>\n<input id="${name}" name="${name}" required ${more}>`;

export const signInPage = (hidden, { email = "", problem = "" } = {}) => frame("Sign in", `<h1>Sign in</h1>
<p class="soft">This is a private copy of Flexmywork.</p>
${problem ? `<p class="problem" role="alert">${safe(problem)}</p>\n` : ""}<form method="post" action="/oauth2/authorize">
${Object.entries(hidden).map(([k, v]) => `<input type="hidden" name="${safe(k)}" value="${safe(v)}">`).join("\n")}
${field("Email", "email", `type="email" maxlength="160" autocomplete="username" value="${safe(email)}"${email ? "" : " autofocus"}`)}
${field("Password", "password", `type="password" maxlength="200" autocomplete="current-password"${email ? " autofocus" : ""}`)}
<button type="submit">Sign in</button>
</form>
<p class="soft">Forgot the password? Whoever runs this server can set a new one.</p>`);

export const sorryPage = (text) => frame("Sign in", `<h1>That did not work</h1>\n<p>${safe(text)}</p>\n<p><a href="/">Open the app</a></p>`);
