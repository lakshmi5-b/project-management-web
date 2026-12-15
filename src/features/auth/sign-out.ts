/**
 * Submits a real form POST to the logout route. Built on the fly because the menu that triggers it
 * unmounts as soon as an item is selected, which would take an in-menu <form> down with it.
 */
export function signOut() {
  const form = document.createElement("form");
  form.method = "post";
  form.action = "/api/session/logout";
  document.body.appendChild(form);
  form.submit();
}
