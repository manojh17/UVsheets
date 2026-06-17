export default function SelectionBar({
  selectedCells,
}) {
  return (
    <div
      style={{
        padding: "8px",
        borderTop: "1px solid #ddd",
      }}
    >
      Selected:
      {" "}
      {selectedCells}
    </div>
  );
}