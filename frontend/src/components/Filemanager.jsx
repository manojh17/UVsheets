import Papa from "papaparse";
import * as XLSX from "xlsx";

export default function FileManager({
  setRowData,
  setColumnDefs,
}) {
  const loadCSV = (file) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,

      complete: (result) => {
        const rows = result.data;

        if (!rows.length) return;

        setRowData(rows);

        setColumnDefs(
          Object.keys(rows[0]).map((key) => ({
            field: key,
            headerName: key,
          }))
        );
      },
    });
  };

  const loadExcel = (file) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      const workbook = XLSX.read(e.target.result, {
        type: "binary",
      });

      const sheetName = workbook.SheetNames[0];

      const worksheet = workbook.Sheets[sheetName];

      const rawData = XLSX.utils.sheet_to_json(
        worksheet,
        {
          header: 1,
          defval: "",
        }
      );

      if (!rawData.length) return;

      const headers = rawData[0];

      const rows = rawData.slice(1).map((row) => {
        const obj = {};

        headers.forEach((header, index) => {
          obj[header] = row[index] ?? "";
        });

        return obj;
      });

      setRowData(rows);

      setColumnDefs(
        headers.map((header) => ({
          field: header,
          headerName: header,
        }))
      );
    };

    reader.readAsBinaryString(file);
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];

    if (!file) return;

    const extension =
      file.name.split(".").pop().toLowerCase();

    if (extension === "csv") {
      loadCSV(file);
    } else if (
      extension === "xlsx" ||
      extension === "xls"
    ) {
      loadExcel(file);
    } else {
      alert("Unsupported file format");
    }
  };

  return (
    <div style={{ padding: "10px" }}>
      <input
        type="file"
        accept=".csv,.xlsx,.xls"
        onChange={handleFileUpload}
      />
    </div>
  );
}