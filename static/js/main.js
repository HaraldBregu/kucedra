import { mountContactForm } from "./contact.js";
import { mountNavigation, mountReveals } from "./navigation.js";
import { mountNightWater } from "./night-water.js";

document.documentElement.classList.add("has-reveals");

function mountPage() {
  mountNavigation();
  mountReveals();
  mountContactForm();
  mountNightWater();
}

mountPage();

document.addEventListener("kucedra:page-ready", mountPage);
