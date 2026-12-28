/**
 * Development only (ADR 0032). Some browser extensions write their own marks into
 * every page before React starts (`bis_skin_checked`, `bis_register`,
 * `__processed_…__`); React then reports a hydration error in code that has none.
 * This wipes those marks as they appear, until the page has started. It is
 * never sent by a production build, where React does not make the report.
 */
const WIPE = `(()=>{const mark=/^(bis_|__processed_)/;
const wipe=(el)=>{for(const n of el.getAttributeNames())if(mark.test(n))el.removeAttribute(n)};
const see=new MutationObserver((l)=>{for(const m of l)wipe(m.target)});
see.observe(document.documentElement,{attributes:true,subtree:true});
addEventListener("load",()=>setTimeout(()=>see.disconnect(),5000),{once:true})})()`;

/** @returns {string | null} the script for <head>, or null outside development */
export const devCleanScript = () => (process.env.NODE_ENV === "development" ? WIPE : null);
