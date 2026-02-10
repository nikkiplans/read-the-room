export default function Layout({ children }) {
  return (
    <main style={styles.page}>
      <section style={styles.container}>
        {children}
      </section>
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    padding: "4rem 1rem",
  },
  container: {
    width: "100%",
    maxWidth: "560px",
    display: "flex",
    flexDirection: "column",
    gap: "3rem",
  },
};
