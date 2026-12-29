import styles from "./CheckoutView.module.css";

/**
 * A labelled box with its hint, or what is wrong with it.
 * @param {{ name: string, label: string, hint?: string, error?: string,
 *           children: (aria: { "aria-invalid"?: true, "aria-describedby"?: string }) => React.ReactNode }} props
 */
export function Field({ name, label, hint, error, children }) {
  const says = error || hint;
  return (
    <div className={styles.field}>
      <label htmlFor={`co-${name}`}>{label}</label>
      {children({ ...(error ? { "aria-invalid": true } : {}), ...(says ? { "aria-describedby": `co-${name}-says` } : {}) })}
      {says ? (
        <p id={`co-${name}-says`} className={error ? styles.trouble : styles.small}>
          {says}
        </p>
      ) : null}
    </div>
  );
}
