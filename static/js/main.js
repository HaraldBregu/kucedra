import { mountContactForm } from "./contact.js";
import { mountNavigation, mountReveals } from "./navigation.js";
import { mountSignalField } from "./shader.js";

document.documentElement.classList.add("has-reveals");

function mountPage() {
  mountReveals();
  mountContactForm();
  mountSignalField();
}

mountNavigation();
mountPage();

document.addEventListener("asteron:page-ready", mountPage);
