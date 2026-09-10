// Problem Metadata, Data Dictionaries, and Preview Data for all 6 AI Benchmark Problems

export const PROBLEM_METADATA = {
  'AI-001': {
    image: '/images/ai-001.jpg',
    tagline: 'Bài toán phân loại nhị phân kinh điển — Dự đoán xác suất sống sót của hành khách trên thảm kịch Titanic.',
    files: [
      { name: 'train.csv', rows: 668, cols: 11, size: '46 KB', desc: 'Tập huấn luyện chứa 668 mẫu có đầy đủ đặc trưng và nhãn Survived (1: Sống sót, 0: Không qua khỏi).' },
      { name: 'X_test.csv', rows: 223, cols: 10, size: '15 KB', desc: 'Tập kiểm thử gồm 223 hành khách (chỉ gồm các đặc trưng đầu vào, KHÔNG CÓ cột Survived).' },
      { name: 'sample_submission.csv', rows: 223, cols: 1, size: '1 KB', desc: 'File mẫu định dạng nộp bài với 1 cột Survived.' }
    ],
    column_types: {
      PassengerId: 'int64',
      Pclass: 'int64',
      Name: 'object',
      Sex: 'object',
      Age: 'float64',
      SibSp: 'int64',
      Parch: 'int64',
      Ticket: 'object',
      Fare: 'float64',
      Cabin: 'object',
      Embarked: 'object',
      Survived: 'int64',
    },
    target_column: 'Survived',
    dictionary: [
      { col: 'PassengerId', type: 'int64', desc: 'Mã định danh duy nhất của hành khách', sample: '1, 2, 3...' },
      { col: 'Pclass', type: 'int64 (1, 2, 3)', desc: 'Hạng vé hành khách (1 = Hạng nhất, 2 = Hạng nhì, 3 = Hạng phổ thông)', sample: '3' },
      { col: 'Name', type: 'object / str', desc: 'Họ và tên hành khách kèm danh xưng (Mr, Mrs, Miss, Master...)', sample: 'Braund, Mr. Owen Harris' },
      { col: 'Sex', type: 'object (category)', desc: 'Giới tính của hành khách (male / female)', sample: 'male' },
      { col: 'Age', type: 'float64', desc: 'Tuổi của hành khách (có giá trị khuyết thiếu NaN cần xử lý)', sample: '22.0' },
      { col: 'SibSp', type: 'int64', desc: 'Số lượng anh chị em / vợ chồng đi cùng trên tàu', sample: '1' },
      { col: 'Parch', type: 'int64', desc: 'Số lượng cha mẹ / con cái đi cùng trên tàu', sample: '0' },
      { col: 'Ticket', type: 'object / str', desc: 'Mã số vé tàu', sample: 'A/5 21171' },
      { col: 'Fare', type: 'float64', desc: 'Giá vé hành khách đã thanh toán (USD)', sample: '7.25' },
      { col: 'Cabin', type: 'object / str', desc: 'Số phòng/khoang cabin (nhiều giá trị khuyết)', sample: 'C85, E46...' },
      { col: 'Embarked', type: 'object (category)', desc: 'Cảng lên tàu (C = Cherbourg, Q = Queenstown, S = Southampton)', sample: 'S' },
      { col: 'Survived (Target)', type: 'int64 (0 / 1)', desc: 'Nhãn mục tiêu cần dự đoán (1 = Sống sót, 0 = Tử vong)', sample: '0 hoặc 1' }
    ],
    train_preview: [
      { PassengerId: 1, Pclass: 3, Name: 'Braund, Mr. Owen Harris', Sex: 'male', Age: 22.0, SibSp: 1, Parch: 0, Ticket: 'A/5 21171', Fare: 7.25, Embarked: 'S', Survived: 0 },
      { PassengerId: 2, Pclass: 1, Name: 'Cumings, Mrs. John Bradley', Sex: 'female', Age: 38.0, SibSp: 1, Parch: 0, Ticket: 'PC 17599', Fare: 71.28, Embarked: 'C', Survived: 1 },
      { PassengerId: 3, Pclass: 3, Name: 'Heikkinen, Miss. Laina', Sex: 'female', Age: 26.0, SibSp: 0, Parch: 0, Ticket: 'STON/O2. 3101282', Fare: 7.925, Embarked: 'S', Survived: 1 },
      { PassengerId: 4, Pclass: 1, Name: 'Futrelle, Mrs. Jacques Heath', Sex: 'female', Age: 35.0, SibSp: 1, Parch: 0, Ticket: '113803', Fare: 53.1, Embarked: 'S', Survived: 1 },
      { PassengerId: 5, Pclass: 3, Name: 'Allen, Mr. William Henry', Sex: 'male', Age: 35.0, SibSp: 0, Parch: 0, Ticket: '373450', Fare: 8.05, Embarked: 'S', Survived: 0 }
    ],
    test_preview: [
      { PassengerId: 892, Pclass: 3, Name: 'Kelly, Mr. James', Sex: 'male', Age: 34.5, SibSp: 0, Parch: 0, Ticket: '330911', Fare: 7.8292, Embarked: 'Q' },
      { PassengerId: 893, Pclass: 3, Name: 'Wilkes, Mrs. James', Sex: 'female', Age: 47.0, SibSp: 1, Parch: 0, Ticket: '363272', Fare: 7.0, Embarked: 'S' },
      { PassengerId: 894, Pclass: 2, Name: 'Myles, Mr. Thomas Francis', Sex: 'male', Age: 62.0, SibSp: 0, Parch: 0, Ticket: '240276', Fare: 9.6875, Embarked: 'Q' },
      { PassengerId: 895, Pclass: 3, Name: 'Wirz, Mr. Albert', Sex: 'male', Age: 27.0, SibSp: 0, Parch: 0, Ticket: '315154', Fare: 8.6625, Embarked: 'S' },
      { PassengerId: 896, Pclass: 3, Name: 'Hirvonen, Mrs. Alexander', Sex: 'female', Age: 22.0, SibSp: 1, Parch: 1, Ticket: '3101298', Fare: 12.2875, Embarked: 'S' }
    ],
    sub_preview: [
      { Survived: 1 },
      { Survived: 0 },
      { Survived: 0 },
      { Survived: 1 },
      { Survived: 0 }
    ]
  },

  'AI-002': {
    image: '/images/ai-002.jpg',
    tagline: 'Phân loại đa lớp 3 loài hoa Iris (Setosa, Versicolor, Virginica) từ 4 đặc trưng đài và cánh hoa.',
    files: [
      { name: 'train.csv', rows: 112, cols: 5, size: '4 KB', desc: '112 mẫu hoa với 4 đặc trưng hình thái học và nhãn species.' },
      { name: 'X_test.csv', rows: 38, cols: 4, size: '2 KB', desc: '38 mẫu hoa kiểm thử không kèm nhãn.' },
      { name: 'sample_submission.csv', rows: 38, cols: 1, size: '1 KB', desc: 'File nộp bài mẫu 38 dòng tên loài hoa.' }
    ],
    column_types: {
      sepal_length: 'float64',
      sepal_width: 'float64',
      petal_length: 'float64',
      petal_width: 'float64',
      species: 'object'
    },
    target_column: 'species',
    dictionary: [
      { col: 'sepal_length', type: 'float64 (cm)', desc: 'Chiều dài đài hoa (sepal length)', sample: '5.1, 4.9, 7.0...' },
      { col: 'sepal_width', type: 'float64 (cm)', desc: 'Chiều rộng đài hoa (sepal width)', sample: '3.5, 3.0, 3.2...' },
      { col: 'petal_length', type: 'float64 (cm)', desc: 'Chiều dài cánh hoa (petal length)', sample: '1.4, 1.4, 4.7...' },
      { col: 'petal_width', type: 'float64 (cm)', desc: 'Chiều rộng cánh hoa (petal width)', sample: '0.2, 0.2, 1.4...' },
      { col: 'species (Target)', type: 'object (category)', desc: 'Tên loài hoa (setosa / versicolor / virginica)', sample: 'setosa' }
    ],
    train_preview: [
      { sepal_length: 5.1, sepal_width: 3.5, petal_length: 1.4, petal_width: 0.2, species: 'setosa' },
      { sepal_length: 4.9, sepal_width: 3.0, petal_length: 1.4, petal_width: 0.2, species: 'setosa' },
      { sepal_length: 7.0, sepal_width: 3.2, petal_length: 4.7, petal_width: 1.4, species: 'versicolor' },
      { sepal_length: 6.4, sepal_width: 3.2, petal_length: 4.5, petal_width: 1.5, species: 'versicolor' },
      { sepal_length: 6.3, sepal_width: 3.3, petal_length: 6.0, petal_width: 2.5, species: 'virginica' }
    ],
    test_preview: [
      { sepal_length: 5.0, sepal_width: 3.6, petal_length: 1.4, petal_width: 0.2 },
      { sepal_length: 5.4, sepal_width: 3.9, petal_length: 1.7, petal_width: 0.4 },
      { sepal_length: 5.5, sepal_width: 2.3, petal_length: 4.0, petal_width: 1.3 },
      { sepal_length: 6.5, sepal_width: 2.8, petal_length: 4.6, petal_width: 1.5 },
      { sepal_length: 7.1, sepal_width: 3.0, petal_length: 5.9, petal_width: 2.1 }
    ],
    sub_preview: [
      { species: 'setosa' },
      { species: 'versicolor' },
      { species: 'virginica' },
      { species: 'setosa' },
      { species: 'versicolor' }
    ]
  },

  'AI-003': {
    image: '/images/ai-003.jpg',
    tagline: 'Phân loại 3 loài chim cánh cụt vùng Palmer (Adelie, Chinstrap, Gentoo) từ các số đo sinh trắc học.',
    files: [
      { name: 'train.csv', rows: 258, cols: 7, size: '12 KB', desc: '258 mẫu chim cánh cụt với các đặc trưng sinh trắc học và nhãn species.' },
      { name: 'X_test.csv', rows: 86, cols: 6, size: '4 KB', desc: '86 mẫu kiểm thử chim cánh cụt không có nhãn.' },
      { name: 'sample_submission.csv', rows: 86, cols: 1, size: '1 KB', desc: 'File nộp bài mẫu chứa 86 dòng tên loài.' }
    ],
    column_types: {
      island: 'object',
      bill_length_mm: 'float64',
      bill_depth_mm: 'float64',
      flipper_length_mm: 'float64',
      body_mass_g: 'float64',
      sex: 'object',
      species: 'object'
    },
    target_column: 'species',
    dictionary: [
      { col: 'island', type: 'object', desc: 'Tên đảo nơi quan sát (Torgersen, Biscoe, Dream)', sample: 'Biscoe' },
      { col: 'bill_length_mm', type: 'float64 (mm)', desc: 'Chiều dài mỏ chim cánh cụt', sample: '39.1, 46.5...' },
      { col: 'bill_depth_mm', type: 'float64 (mm)', desc: 'Độ sâu/dày của mỏ chim cánh cụt', sample: '18.7, 17.9...' },
      { col: 'flipper_length_mm', type: 'float64 (mm)', desc: 'Chiều dài cánh chim cánh cụt', sample: '181.0, 215.0...' },
      { col: 'body_mass_g', type: 'float64 (g)', desc: 'Khối lượng cơ thể chim cánh cụt', sample: '3750.0, 5200.0...' },
      { col: 'sex', type: 'object', desc: 'Giới tính (MALE / FEMALE)', sample: 'MALE' },
      { col: 'species (Target)', type: 'object', desc: 'Tên loài chim (Adelie / Chinstrap / Gentoo)', sample: 'Adelie' }
    ],
    train_preview: [
      { island: 'Torgersen', bill_length_mm: 39.1, bill_depth_mm: 18.7, flipper_length_mm: 181.0, body_mass_g: 3750.0, sex: 'MALE', species: 'Adelie' },
      { island: 'Biscoe', bill_length_mm: 46.1, bill_depth_mm: 13.2, flipper_length_mm: 211.0, body_mass_g: 4500.0, sex: 'FEMALE', species: 'Gentoo' },
      { island: 'Dream', bill_length_mm: 50.0, bill_depth_mm: 19.5, flipper_length_mm: 196.0, body_mass_g: 3900.0, sex: 'MALE', species: 'Chinstrap' },
      { island: 'Torgersen', bill_length_mm: 39.3, bill_depth_mm: 20.6, flipper_length_mm: 190.0, body_mass_g: 3650.0, sex: 'MALE', species: 'Adelie' },
      { island: 'Biscoe', bill_length_mm: 48.7, bill_depth_mm: 14.1, flipper_length_mm: 210.0, body_mass_g: 4450.0, sex: 'FEMALE', species: 'Gentoo' }
    ],
    test_preview: [
      { island: 'Biscoe', bill_length_mm: 45.2, bill_depth_mm: 14.8, flipper_length_mm: 212.0, body_mass_g: 5200.0, sex: 'FEMALE' },
      { island: 'Dream', bill_length_mm: 49.5, bill_depth_mm: 19.0, flipper_length_mm: 200.0, body_mass_g: 3800.0, sex: 'MALE' },
      { island: 'Torgersen', bill_length_mm: 38.6, bill_depth_mm: 21.2, flipper_length_mm: 191.0, body_mass_g: 3800.0, sex: 'MALE' },
      { island: 'Biscoe', bill_length_mm: 47.6, bill_depth_mm: 14.5, flipper_length_mm: 215.0, body_mass_g: 5400.0, sex: 'MALE' },
      { island: 'Dream', bill_length_mm: 51.3, bill_depth_mm: 19.9, flipper_length_mm: 198.0, body_mass_g: 3700.0, sex: 'MALE' }
    ],
    sub_preview: [
      { species: 'Adelie' },
      { species: 'Gentoo' },
      { species: 'Chinstrap' },
      { species: 'Adelie' },
      { species: 'Gentoo' }
    ]
  },

  'AI-004': {
    image: '/images/ai-004.svg',
    tagline: 'Chẩn đoán y khoa nguy cơ bệnh tiểu đường dựa trên các chỉ số sinh hóa lâm sàng.',
    files: [
      { name: 'train.csv', rows: 576, cols: 9, size: '22 KB', desc: '576 mẫu bệnh án có 8 chỉ số lâm sàng và nhãn Outcome.' },
      { name: 'X_test.csv', rows: 192, cols: 8, size: '7 KB', desc: '192 mẫu kiểm thử y khoa cần dự đoán xác suất.' },
      { name: 'sample_submission.csv', rows: 192, cols: 1, size: '1 KB', desc: 'File mẫu 192 dòng xác suất/nhãn dự đoán.' }
    ],
    column_types: {
      Pregnancies: 'int64',
      Glucose: 'float64',
      BloodPressure: 'float64',
      SkinThickness: 'float64',
      Insulin: 'float64',
      BMI: 'float64',
      DiabetesPedigreeFunction: 'float64',
      Age: 'int64',
      Outcome: 'int64'
    },
    target_column: 'Outcome',
    dictionary: [
      { col: 'Pregnancies', type: 'int64', desc: 'Số lần mang thai của bệnh nhân', sample: '6, 1, 8...' },
      { col: 'Glucose', type: 'float64 (mg/dL)', desc: 'Nồng độ đường huyết sau 2 giờ làm xét nghiệm dung nạp đường', sample: '148.0, 85.0...' },
      { col: 'BloodPressure', type: 'float64 (mm Hg)', desc: 'Huyết áp tâm trương', sample: '72.0, 66.0...' },
      { col: 'SkinThickness', type: 'float64 (mm)', desc: 'Độ dày nếp gấp da cơ tam đầu cánh tay', sample: '35.0, 29.0...' },
      { col: 'Insulin', type: 'float64 (mu U/ml)', desc: 'Nồng độ insulin huyết thanh sau 2 giờ', sample: '0.0, 94.0...' },
      { col: 'BMI', type: 'float64 (kg/m²)', desc: 'Chỉ số khối cơ thể (Cân nặng / Chiều cao bình phương)', sample: '33.6, 26.6...' },
      { col: 'DiabetesPedigreeFunction', type: 'float64', desc: 'Hệ số di truyền/phả hệ bệnh tiểu đường trong gia đình', sample: '0.627, 0.351...' },
      { col: 'Age', type: 'int64', desc: 'Tuổi của bệnh nhân', sample: '50, 31, 32...' },
      { col: 'Outcome (Target)', type: 'int64 (0 / 1)', desc: 'Tình trạng mắc bệnh (1 = Dương tính, 0 = Âm tính)', sample: '1 hoặc 0' }
    ],
    train_preview: [
      { Pregnancies: 6, Glucose: 148, BloodPressure: 72, SkinThickness: 35, Insulin: 0, BMI: 33.6, DiabetesPedigreeFunction: 0.627, Age: 50, Outcome: 1 },
      { Pregnancies: 1, Glucose: 85, BloodPressure: 66, SkinThickness: 29, Insulin: 0, BMI: 26.6, DiabetesPedigreeFunction: 0.351, Age: 31, Outcome: 0 },
      { Pregnancies: 8, Glucose: 183, BloodPressure: 64, SkinThickness: 0, Insulin: 0, BMI: 23.3, DiabetesPedigreeFunction: 0.672, Age: 32, Outcome: 1 },
      { Pregnancies: 1, Glucose: 89, BloodPressure: 66, SkinThickness: 23, Insulin: 94, BMI: 28.1, DiabetesPedigreeFunction: 0.167, Age: 21, Outcome: 0 },
      { Pregnancies: 0, Glucose: 137, BloodPressure: 40, SkinThickness: 35, Insulin: 168, BMI: 43.1, DiabetesPedigreeFunction: 2.288, Age: 33, Outcome: 1 }
    ],
    test_preview: [
      { Pregnancies: 5, Glucose: 116, BloodPressure: 74, SkinThickness: 0, Insulin: 0, BMI: 25.6, DiabetesPedigreeFunction: 0.201, Age: 30 },
      { Pregnancies: 3, Glucose: 78, BloodPressure: 50, SkinThickness: 32, Insulin: 88, BMI: 31.0, DiabetesPedigreeFunction: 0.248, Age: 26 },
      { Pregnancies: 10, Glucose: 115, BloodPressure: 0, SkinThickness: 0, Insulin: 0, BMI: 35.3, DiabetesPedigreeFunction: 0.134, Age: 29 },
      { Pregnancies: 2, Glucose: 197, BloodPressure: 70, SkinThickness: 45, Insulin: 543, BMI: 30.5, DiabetesPedigreeFunction: 0.158, Age: 53 },
      { Pregnancies: 8, Glucose: 125, BloodPressure: 96, SkinThickness: 0, Insulin: 0, BMI: 0.0, DiabetesPedigreeFunction: 0.232, Age: 54 }
    ],
    sub_preview: [
      { Outcome: 1 },
      { Outcome: 0 },
      { Outcome: 1 },
      { Outcome: 0 },
      { Outcome: 1 }
    ]
  },

  'AI-005': {
    image: '/images/ai-005.svg',
    tagline: 'Dự báo giá trị bất động sản vùng ngoại ô Boston bằng mô hình Hồi quy với hàm mất mát sai số toàn phương RMSE.',
    files: [
      { name: 'train.csv', rows: 380, cols: 14, size: '28 KB', desc: '380 khu vực dân cư kèm giá bán thực tế medv.' },
      { name: 'X_test.csv', rows: 126, cols: 13, size: '9 KB', desc: '126 khu vực kiểm thử không có giá bán.' },
      { name: 'sample_submission.csv', rows: 126, cols: 1, size: '1 KB', desc: 'File nộp bài mẫu 126 dòng giá dự đoán.' }
    ],
    column_types: {
      crim: 'float64',
      zn: 'float64',
      indus: 'float64',
      chas: 'int64',
      nox: 'float64',
      rm: 'float64',
      age: 'float64',
      dis: 'float64',
      rad: 'int64',
      tax: 'float64',
      ptratio: 'float64',
      b: 'float64',
      lstat: 'float64',
      medv: 'float64'
    },
    target_column: 'medv',
    dictionary: [
      { col: 'crim', type: 'float64', desc: 'Tỷ lệ tội phạm bình quân đầu người theo thị trấn', sample: '0.00632, 0.02731...' },
      { col: 'zn', type: 'float64', desc: 'Tỷ lệ đất ở được quy hoạch cho các lô đất trên 25.000 sq.ft.', sample: '18.0, 0.0...' },
      { col: 'indus', type: 'float64', desc: 'Tỷ lệ diện tích kinh doanh phi bán lẻ', sample: '2.31, 7.07...' },
      { col: 'chas', type: 'int64 (0 / 1)', desc: 'Biến giả giáp sông Charles (= 1 nếu giáp sông, ngược lại = 0)', sample: '0' },
      { col: 'nox', type: 'float64', desc: 'Nồng độ khí oxit nitric (phần 10 triệu)', sample: '0.538' },
      { col: 'rm', type: 'float64', desc: 'Số lượng phòng trung bình trên mỗi căn hộ', sample: '6.575, 7.185...' },
      { col: 'age', type: 'float64', desc: 'Tỷ lệ các căn hộ do chủ sở hữu xây dựng trước năm 1940', sample: '65.2, 78.9...' },
      { col: 'dis', type: 'float64', desc: 'Khoảng cách có trọng số đến 5 trung tâm việc làm tại Boston', sample: '4.09, 4.967...' },
      { col: 'rad', type: 'int64', desc: 'Chỉ số khả năng tiếp cận các đường cao tốc vành đai', sample: '1, 2, 24...' },
      { col: 'tax', type: 'float64', desc: 'Mức thuế tài sản toàn giá trị trên mỗi 10.000 USD', sample: '296.0, 242.0...' },
      { col: 'ptratio', type: 'float64', desc: 'Tỷ lệ học sinh trên giáo viên theo thị trấn', sample: '15.3, 17.8...' },
      { col: 'b', type: 'float64', desc: 'Chỉ số tỷ lệ cư dân gốc Phi 1000(Bk - 0.63)^2', sample: '396.9, 392.83...' },
      { col: 'lstat', type: 'float64 (%)', desc: 'Tỷ lệ phần trăm dân số có địa vị kinh tế xã hội thấp', sample: '4.98, 9.14...' },
      { col: 'medv (Target)', type: 'float64 ($1000s)', desc: 'Giá trị trung vị của nhà ở do chủ sở hữu tính bằng nghìn USD', sample: '24.0, 21.6, 34.7...' }
    ],
    train_preview: [
      { crim: 0.00632, zn: 18.0, indus: 2.31, chas: 0, nox: 0.538, rm: 6.575, age: 65.2, dis: 4.09, rad: 1, tax: 296.0, ptratio: 15.3, b: 396.9, lstat: 4.98, medv: 24.0 },
      { crim: 0.02731, zn: 0.0, indus: 7.07, chas: 0, nox: 0.469, rm: 6.421, age: 78.9, dis: 4.9671, rad: 2, tax: 242.0, ptratio: 17.8, b: 396.9, lstat: 9.14, medv: 21.6 },
      { crim: 0.02729, zn: 0.0, indus: 7.07, chas: 0, nox: 0.469, rm: 7.185, age: 61.1, dis: 4.9671, rad: 2, tax: 242.0, ptratio: 17.8, b: 392.83, lstat: 4.03, medv: 34.7 },
      { crim: 0.03237, zn: 0.0, indus: 2.18, chas: 0, nox: 0.458, rm: 6.998, age: 45.8, dis: 6.0622, rad: 3, tax: 222.0, ptratio: 18.7, b: 394.63, lstat: 2.94, medv: 33.4 },
      { crim: 0.06905, zn: 0.0, indus: 2.18, chas: 0, nox: 0.458, rm: 7.147, age: 54.2, dis: 6.0622, rad: 3, tax: 222.0, ptratio: 18.7, b: 396.9, lstat: 5.33, medv: 36.2 }
    ],
    test_preview: [
      { crim: 0.02985, zn: 0.0, indus: 2.18, chas: 0, nox: 0.458, rm: 6.43, age: 58.7, dis: 6.0622, rad: 3, tax: 222.0, ptratio: 18.7, b: 394.12, lstat: 5.21 },
      { crim: 0.08829, zn: 12.5, indus: 7.87, chas: 0, nox: 0.524, rm: 6.012, age: 66.6, dis: 5.5605, rad: 5, tax: 311.0, ptratio: 15.2, b: 395.6, lstat: 12.43 },
      { crim: 0.14455, zn: 12.5, indus: 7.87, chas: 0, nox: 0.524, rm: 6.172, age: 96.1, dis: 5.9505, rad: 5, tax: 311.0, ptratio: 15.2, b: 396.9, lstat: 19.15 },
      { crim: 0.21124, zn: 12.5, indus: 7.87, chas: 0, nox: 0.524, rm: 5.631, age: 100.0, dis: 6.0821, rad: 5, tax: 311.0, ptratio: 15.2, b: 386.63, lstat: 29.93 },
      { crim: 0.17004, zn: 12.5, indus: 7.87, chas: 0, nox: 0.524, rm: 6.004, age: 85.9, dis: 6.5921, rad: 5, tax: 311.0, ptratio: 15.2, b: 386.71, lstat: 17.1 }
    ],
    sub_preview: [
      { medv: 24.0 },
      { medv: 18.5 },
      { medv: 31.2 },
      { medv: 22.8 },
      { medv: 19.4 }
    ]
  },

  'AI-006': {
    image: '/images/ai-006.svg',
    tagline: 'Xử lý ngôn ngữ tự nhiên tiếng Việt — Phân loại cảm xúc bình luận (Positive, Neutral, Negative).',
    files: [
      { name: 'train.csv', rows: 60, cols: 2, size: '4 KB', desc: '60 câu bình luận mẫu đã gán nhãn cảm xúc.' },
      { name: 'X_test.csv', rows: 30, cols: 1, size: '2 KB', desc: '30 câu bình luận kiểm thử không kèm nhãn.' },
      { name: 'sample_submission.csv', rows: 30, cols: 1, size: '1 KB', desc: 'File mẫu 30 dòng nhãn dự đoán.' }
    ],
    column_types: {
      text: 'string',
      label: 'object'
    },
    target_column: 'label',
    dictionary: [
      { col: 'text', type: 'string', desc: 'Nội dung bình luận hoặc đánh giá sản phẩm bằng tiếng Việt', sample: '"Sản phẩm rất tốt, giao nhanh..."' },
      { col: 'label (Target)', type: 'object (category)', desc: 'Nhãn cảm xúc (positive / neutral / negative)', sample: 'positive' }
    ],
    train_preview: [
      { text: 'Sản phẩm rất tốt, đóng gói cẩn thận, giao hàng siêu nhanh!', label: 'positive' },
      { text: 'Chất lượng tạm ổn, giá thành hợp lý trong tầm giá.', label: 'neutral' },
      { text: 'Hàng lỗi, không giống mô tả, rất thất vọng và không hài lòng.', label: 'negative' },
      { text: 'Tuyệt vời, 5 sao cho shop, sẽ ủng hộ tiếp!', label: 'positive' },
      { text: 'Dịch vụ kém, nhân viên tư vấn thiếu nhiệt tình.', label: 'negative' }
    ],
    test_preview: [
      { text: 'Giao hàng nhanh nhưng chất lượng vải hơi mỏng.' },
      { text: 'Shop phục vụ rất nhiệt tình, giải đáp chu đáo từng câu hỏi.' },
      { text: 'Quá tệ, vừa dùng được 2 ngày đã chập điện, không bao giờ mua lại!' },
      { text: 'Sản phẩm đẹp xuất sắc, đóng gói kỹ càng 3 lớp.' },
      { text: 'Màu sắc hơi khác so với ảnh chụp một chút nhưng vẫn dùng được.' }
    ],
    sub_preview: [
      { label: 'positive' },
      { label: 'neutral' },
      { label: 'negative' },
      { label: 'positive' },
      { label: 'neutral' }
    ]
  },

  'AI-007': {
    image: '/images/ai-007.jpg',
    tagline: 'Dự đoán nguy cơ đột quỵ não dựa trên hồ sơ bệnh án và các chỉ số sức khỏe tim mạch.',
    files: [
      { name: 'train.csv', rows: 75, cols: 7, size: '2 KB', desc: '75 bệnh nhân kèm thông tin nhãn có tiền sử đột quỵ (stroke).' },
      { name: 'X_test.csv', rows: 25, cols: 6, size: '1 KB', desc: '25 bệnh nhân kiểm thử cần phân loại nguy cơ.' },
      { name: 'sample_submission.csv', rows: 25, cols: 2, size: '1 KB', desc: 'File nộp bài mẫu với cột stroke.' }
    ],
    column_types: {
      id: 'int64',
      age: 'float64',
      hypertension: 'int64',
      heart_disease: 'int64',
      avg_glucose_level: 'float64',
      bmi: 'float64',
      stroke: 'int64'
    },
    target_column: 'stroke',
    dictionary: [
      { col: 'id', type: 'int64', desc: 'Mã định danh bệnh nhân', sample: '84, 54...' },
      { col: 'age', type: 'float64', desc: 'Độ tuổi của bệnh nhân', sample: '34, 64...' },
      { col: 'hypertension', type: 'int64 (0/1)', desc: 'Tiền sử bệnh tăng huyết áp (1: Có, 0: Không)', sample: '0, 1' },
      { col: 'heart_disease', type: 'int64 (0/1)', desc: 'Tiền sử bệnh tim mạch (1: Có, 0: Không)', sample: '0, 1' },
      { col: 'avg_glucose_level', type: 'float64', desc: 'Nồng độ đường huyết trung bình trong máu (mg/dL)', sample: '147.7, 123.7...' },
      { col: 'bmi', type: 'float64', desc: 'Chỉ số khối cơ thể Body Mass Index (kg/m²)', sample: '31.0, 25.0...' },
      { col: 'stroke (Target)', type: 'int64 (0/1)', desc: 'Bệnh nhân có từng bị đột quỵ hay không (1: Có, 0: Không)', sample: '0, 1' }
    ],
    train_preview: [
      { id: 84, age: 64, hypertension: 0, heart_disease: 0, avg_glucose_level: 147.7, bmi: 31.0, stroke: 1 },
      { id: 54, age: 34, hypertension: 0, heart_disease: 0, avg_glucose_level: 123.7, bmi: 31.0, stroke: 0 },
      { id: 25, age: 54, hypertension: 0, heart_disease: 0, avg_glucose_level: 104.5, bmi: 27.3, stroke: 0 },
      { id: 91, age: 78, hypertension: 1, heart_disease: 1, avg_glucose_level: 216.5, bmi: 30.6, stroke: 1 },
      { id: 12, age: 45, hypertension: 0, heart_disease: 0, avg_glucose_level: 89.2, bmi: 24.1, stroke: 0 }
    ],
    test_preview: [
      { id: 58, age: 38, hypertension: 0, heart_disease: 0, avg_glucose_level: 126.9, bmi: 35.0 },
      { id: 76, age: 56, hypertension: 0, heart_disease: 0, avg_glucose_level: 141.3, bmi: 23.0 },
      { id: 33, age: 63, hypertension: 1, heart_disease: 0, avg_glucose_level: 106.9, bmi: 25.0 },
      { id: 62, age: 49, hypertension: 0, heart_disease: 0, avg_glucose_level: 92.4, bmi: 28.5 },
      { id: 19, age: 72, hypertension: 1, heart_disease: 0, avg_glucose_level: 168.1, bmi: 32.2 }
    ],
    sub_preview: [
      { stroke: 1 },
      { stroke: 0 },
      { stroke: 0 },
      { stroke: 1 },
      { stroke: 0 }
    ]
  },

  'AI-008': {
    image: '/images/ai-008.jpg',
    tagline: 'Bài toán hồi quy thực tế kinh điển trên Kaggle — Dự đoán chi phí bảo hiểm y tế cá nhân hàng năm.',
    files: [
      { name: 'train.csv', rows: 1003, cols: 7, size: '48 KB', desc: 'Tập huấn luyện 1003 khách hàng bảo hiểm kèm chi phí y tế thực tế (charges).' },
      { name: 'X_test.csv', rows: 335, cols: 6, size: '15 KB', desc: 'Tập kiểm thử 335 khách hàng cần dự đoán (không có cột charges).' },
      { name: 'sample_submission.csv', rows: 335, cols: 1, size: '3 KB', desc: 'File mẫu định dạng nộp bài với cột charges.' }
    ],
    column_types: {
      age: 'int64',
      sex: 'object',
      bmi: 'float64',
      children: 'int64',
      smoker: 'object',
      region: 'object',
      charges: 'float64'
    },
    target_column: 'charges',
    dictionary: [
      { col: 'age', type: 'int64', desc: 'Tuổi của người thụ hưởng bảo hiểm chính', sample: '19, 45, 64...' },
      { col: 'sex', type: 'object', desc: 'Giới tính của người mua bảo hiểm (female / male)', sample: 'female, male' },
      { col: 'bmi', type: 'float64', desc: 'Chỉ số khối cơ thể (kg/m²), tối ưu từ 18.5 đến 24.9', sample: '25.175, 30.02...' },
      { col: 'children', type: 'int64', desc: 'Số lượng trẻ em / người phụ thuộc được bảo hiểm chi trả', sample: '0, 1, 2, 3...' },
      { col: 'smoker', type: 'object', desc: 'Người được bảo hiểm có hút thuốc hay không (yes / no)', sample: 'yes, no' },
      { col: 'region', type: 'object', desc: 'Khu vực dân cư cư trú tại Hoa Kỳ (northeast, northwest, southeast, southwest)', sample: 'northwest' },
      { col: 'charges (Target)', type: 'float64 (USD)', desc: 'Tổng chi phí y tế được bảo hiểm thanh toán hàng năm', sample: '9095.07, 33750.29...' }
    ],
    train_preview: [
      { age: 45, sex: 'female', bmi: 25.175, children: 2, smoker: 'no', region: 'northeast', charges: 9095.07 },
      { age: 36, sex: 'female', bmi: 30.02, children: 0, smoker: 'no', region: 'northwest', charges: 5272.18 },
      { age: 64, sex: 'female', bmi: 26.885, children: 0, smoker: 'yes', region: 'northwest', charges: 29330.98 },
      { age: 46, sex: 'male', bmi: 25.745, children: 3, smoker: 'no', region: 'northwest', charges: 9301.89 },
      { age: 19, sex: 'male', bmi: 31.92, children: 0, smoker: 'yes', region: 'northwest', charges: 33750.29 }
    ],
    test_preview: [
      { age: 55, sex: 'female', bmi: 37.1, children: 0, smoker: 'no', region: 'southwest' },
      { age: 48, sex: 'male', bmi: 29.6, children: 0, smoker: 'no', region: 'southwest' },
      { age: 18, sex: 'female', bmi: 37.29, children: 1, smoker: 'no', region: 'southeast' },
      { age: 48, sex: 'male', bmi: 28.0, children: 1, smoker: 'yes', region: 'southwest' },
      { age: 19, sex: 'male', bmi: 36.955, children: 0, smoker: 'yes', region: 'northwest' }
    ],
    sub_preview: [
      { charges: 9095.07 },
      { charges: 9095.07 },
      { charges: 9095.07 },
      { charges: 9095.07 },
      { charges: 9095.07 }
    ]
  },

  'AI-009': {
    image: '/images/ai-009.jpg',
    tagline: 'Dự đoán giá nhà theo khối điều tra dân số California dựa trên các chỉ số không gian và thu nhập.',
    files: [
      { name: 'train.csv', rows: 750, cols: 9, size: '52 KB', desc: '750 khu nhà dân cư California kèm giá nhà trung vị MedHouseVal.' },
      { name: 'X_test.csv', rows: 250, cols: 8, size: '17 KB', desc: '250 khu nhà kiểm thử cần dự báo giá.' },
      { name: 'sample_submission.csv', rows: 250, cols: 1, size: '2 KB', desc: 'File nộp bài mẫu chứa cột MedHouseVal.' }
    ],
    column_types: {
      MedInc: 'float64',
      HouseAge: 'float64',
      AveRooms: 'float64',
      AveBedrms: 'float64',
      Population: 'int64',
      AveOccup: 'float64',
      Latitude: 'float64',
      Longitude: 'float64',
      MedHouseVal: 'float64'
    },
    target_column: 'MedHouseVal',
    dictionary: [
      { col: 'MedInc', type: 'float64', desc: 'Thu nhập trung vị của các hộ gia đình trong khối ($10,000s USD)', sample: '4.368' },
      { col: 'HouseAge', type: 'float64', desc: 'Độ tuổi trung vị của các ngôi nhà trong khối (năm)', sample: '28.0' },
      { col: 'AveRooms', type: 'float64', desc: 'Số phòng ở bình quân trên mỗi hộ gia đình', sample: '6.393' },
      { col: 'AveBedrms', type: 'float64', desc: 'Số phòng ngủ bình quân trên mỗi hộ gia đình', sample: '1.012' },
      { col: 'Population', type: 'int64', desc: 'Tổng số dân cư sinh sống trong khối điều tra', sample: '1304' },
      { col: 'AveOccup', type: 'float64', desc: 'Số lượng nhân khẩu bình quân trong một hộ', sample: '3.105' },
      { col: 'Latitude', type: 'float64', desc: 'Tọa độ vĩ độ địa lý của khu nhà', sample: '34.18' },
      { col: 'Longitude', type: 'float64', desc: 'Tọa độ kinh độ địa lý của khu nhà', sample: '-117.3' },
      { col: 'MedHouseVal (Target)', type: 'float64 ($100,000s)', desc: 'Giá trị nhà trung vị tính bằng trăm nghìn USD', sample: '1.111, 3.625...' }
    ],
    train_preview: [
      { MedInc: 4.368, HouseAge: 28.0, AveRooms: 6.393, AveBedrms: 1.012, Population: 1304, AveOccup: 3.105, Latitude: 34.18, Longitude: -117.3, MedHouseVal: 1.111 },
      { MedInc: 2.609, HouseAge: 20.0, AveRooms: 5.069, AveBedrms: 1.296, Population: 590, AveOccup: 3.122, Latitude: 36.25, Longitude: -121.84, MedHouseVal: 3.625 },
      { MedInc: 3.286, HouseAge: 37.0, AveRooms: 4.713, AveBedrms: 1.022, Population: 1504, AveOccup: 4.642, Latitude: 34.12, Longitude: -117.99, MedHouseVal: 1.301 },
      { MedInc: 3.438, HouseAge: 17.0, AveRooms: 4.156, AveBedrms: 1.022, Population: 412, AveOccup: 2.289, Latitude: 37.4, Longitude: -122.09, MedHouseVal: 2.906 },
      { MedInc: 10.368, HouseAge: 37.0, AveRooms: 8.078, AveBedrms: 1.123, Population: 394, AveOccup: 2.558, Latitude: 33.61, Longitude: -117.92, MedHouseVal: 5.0 }
    ],
    test_preview: [
      { MedInc: 15.0, HouseAge: 48.0, AveRooms: 9.73, AveBedrms: 1.052, Population: 770, AveOccup: 3.105, Latitude: 34.08, Longitude: -118.42 },
      { MedInc: 4.661, HouseAge: 29.0, AveRooms: 4.73, AveBedrms: 0.979, Population: 2630, AveOccup: 3.033, Latitude: 34.22, Longitude: -118.53 },
      { MedInc: 2.773, HouseAge: 34.0, AveRooms: 3.047, AveBedrms: 0.88, Population: 1134, AveOccup: 4.867, Latitude: 33.94, Longitude: -118.21 },
      { MedInc: 2.336, HouseAge: 22.0, AveRooms: 6.468, AveBedrms: 1.181, Population: 1076, AveOccup: 3.816, Latitude: 36.35, Longitude: -119.45 },
      { MedInc: 3.737, HouseAge: 37.0, AveRooms: 5.282, AveBedrms: 0.988, Population: 1285, AveOccup: 2.278, Latitude: 32.76, Longitude: -117.04 }
    ],
    sub_preview: [
      { MedHouseVal: 1.111 },
      { MedHouseVal: 1.111 },
      { MedHouseVal: 1.111 },
      { MedHouseVal: 1.111 },
      { MedHouseVal: 1.111 }
    ]
  },

  'AI-010': {
    image: '/images/ai-010.jpg',
    tagline: 'Chẩn đoán phân loại u vú ác tính hay lành tính từ hình ảnh sinh thiết chọc hút kim nhỏ FNA.',
    files: [
      { name: 'train.csv', rows: 426, cols: 11, size: '36 KB', desc: '426 hồ sơ bệnh án có nhãn chẩn đoán sinh thiết (diagnosis).' },
      { name: 'X_test.csv', rows: 143, cols: 10, size: '12 KB', desc: '143 ca bệnh kiểm thử cần dự đoán (0 hoặc 1).' },
      { name: 'sample_submission.csv', rows: 143, cols: 1, size: '1 KB', desc: 'File nộp bài mẫu với cột diagnosis.' }
    ],
    column_types: {
      radius_mean: 'float64',
      texture_mean: 'float64',
      perimeter_mean: 'float64',
      area_mean: 'float64',
      smoothness_mean: 'float64',
      compactness_mean: 'float64',
      concavity_mean: 'float64',
      concave_points_mean: 'float64',
      symmetry_mean: 'float64',
      fractal_dimension_mean: 'float64',
      diagnosis: 'int64'
    },
    target_column: 'diagnosis',
    dictionary: [
      { col: 'radius_mean', type: 'float64', desc: 'Khoảng cách trung bình từ tâm tới các điểm trên đường bao nhân tế bào', sample: '12.47' },
      { col: 'texture_mean', type: 'float64', desc: 'Độ lệch chuẩn của các giá trị mức xám ảnh chụp', sample: '18.6' },
      { col: 'perimeter_mean', type: 'float64', desc: 'Chu vi trung bình của nhân tế bào sinh thiết', sample: '81.09' },
      { col: 'area_mean', type: 'float64', desc: 'Diện tích trung bình của nhân tế bào', sample: '481.9' },
      { col: 'smoothness_mean', type: 'float64', desc: 'Độ biến thiên cục bộ về độ dài bán kính', sample: '0.0996' },
      { col: 'compactness_mean', type: 'float64', desc: 'Độ nén chặt hình học (perimeter^2 / area - 1.0)', sample: '0.1058' },
      { col: 'concavity_mean', type: 'float64', desc: 'Mức độ nghiêm trọng của các phần lõm trên đường bao', sample: '0.08' },
      { col: 'concave_points_mean', type: 'float64', desc: 'Số lượng điểm lõm trên đường bao tế bào', sample: '0.0382' },
      { col: 'symmetry_mean', type: 'float64', desc: 'Tính đối xứng tương quan của nhân tế bào', sample: '0.1925' },
      { col: 'fractal_dimension_mean', type: 'float64', desc: 'Xấp xỉ đường bờ fractal (coastline approximation - 1)', sample: '0.0637' },
      { col: 'diagnosis (Target)', type: 'int64 (0 / 1)', desc: 'Kết quả chẩn đoán mô bệnh học (1: Ác tính - Malignant, 0: Lành tính - Benign)', sample: '0, 1' }
    ],
    train_preview: [
      { radius_mean: 12.47, texture_mean: 18.6, perimeter_mean: 81.09, area_mean: 481.9, smoothness_mean: 0.0996, compactness_mean: 0.1058, concavity_mean: 0.08, concave_points_mean: 0.0382, symmetry_mean: 0.1925, fractal_dimension_mean: 0.0637, diagnosis: 1 },
      { radius_mean: 18.94, texture_mean: 21.31, perimeter_mean: 123.6, area_mean: 1130.0, smoothness_mean: 0.0901, compactness_mean: 0.1029, concavity_mean: 0.108, concave_points_mean: 0.0795, symmetry_mean: 0.1582, fractal_dimension_mean: 0.0546, diagnosis: 0 },
      { radius_mean: 15.46, texture_mean: 19.48, perimeter_mean: 101.7, area_mean: 748.9, smoothness_mean: 0.1092, compactness_mean: 0.1223, concavity_mean: 0.1466, concave_points_mean: 0.0809, symmetry_mean: 0.1931, fractal_dimension_mean: 0.058, diagnosis: 0 },
      { radius_mean: 12.4, texture_mean: 17.68, perimeter_mean: 81.47, area_mean: 467.8, smoothness_mean: 0.1054, compactness_mean: 0.1316, concavity_mean: 0.0774, concave_points_mean: 0.028, symmetry_mean: 0.1811, fractal_dimension_mean: 0.071, diagnosis: 1 },
      { radius_mean: 11.54, texture_mean: 14.44, perimeter_mean: 74.65, area_mean: 402.9, smoothness_mean: 0.0998, compactness_mean: 0.112, concavity_mean: 0.0674, concave_points_mean: 0.0259, symmetry_mean: 0.1818, fractal_dimension_mean: 0.0678, diagnosis: 1 }
    ],
    test_preview: [
      { radius_mean: 15.46, texture_mean: 23.95, perimeter_mean: 103.8, area_mean: 731.3, smoothness_mean: 0.1183, compactness_mean: 0.187, concavity_mean: 0.203, concave_points_mean: 0.0852, symmetry_mean: 0.1807, fractal_dimension_mean: 0.0708 },
      { radius_mean: 9.876, texture_mean: 17.27, perimeter_mean: 62.92, area_mean: 295.4, smoothness_mean: 0.1089, compactness_mean: 0.0723, concavity_mean: 0.0176, concave_points_mean: 0.0195, symmetry_mean: 0.1934, fractal_dimension_mean: 0.0628 },
      { radius_mean: 15.49, texture_mean: 19.97, perimeter_mean: 102.4, area_mean: 744.7, smoothness_mean: 0.116, compactness_mean: 0.1562, concavity_mean: 0.1891, concave_points_mean: 0.0911, symmetry_mean: 0.1929, fractal_dimension_mean: 0.0674 },
      { radius_mean: 19.4, texture_mean: 18.18, perimeter_mean: 127.2, area_mean: 1145.0, smoothness_mean: 0.1037, compactness_mean: 0.1442, concavity_mean: 0.1626, concave_points_mean: 0.0946, symmetry_mean: 0.1893, fractal_dimension_mean: 0.0589 },
      { radius_mean: 8.878, texture_mean: 15.49, perimeter_mean: 56.74, area_mean: 241.0, smoothness_mean: 0.0829, compactness_mean: 0.077, concavity_mean: 0.0472, concave_points_mean: 0.0238, symmetry_mean: 0.193, fractal_dimension_mean: 0.0662 }
    ],
    sub_preview: [
      { diagnosis: 1 },
      { diagnosis: 1 },
      { diagnosis: 1 },
      { diagnosis: 1 },
      { diagnosis: 1 }
    ]
  },

  'AI-011': {
    image: '/images/ai-011.jpg',
    tagline: 'Dự đoán tỷ lệ khách hàng rời bỏ dịch vụ ngân hàng (Customer Churn) phục vụ chiến lược giữ chân khách hàng.',
    files: [
      { name: 'train.csv', rows: 750, cols: 11, size: '54 KB', desc: '750 hồ sơ khách hàng ngân hàng kèm nhãn trạng thái rời bỏ (Exited).' },
      { name: 'X_test.csv', rows: 250, cols: 10, size: '18 KB', desc: '250 khách hàng kiểm thử cần dự báo nguy cơ rời bỏ.' },
      { name: 'sample_submission.csv', rows: 250, cols: 1, size: '2 KB', desc: 'File mẫu định dạng nộp bài với cột Exited.' }
    ],
    column_types: {
      CreditScore: 'int64',
      Geography: 'str',
      Gender: 'str',
      Age: 'int64',
      Tenure: 'int64',
      Balance: 'float64',
      NumOfProducts: 'int64',
      HasCrCard: 'int64',
      IsActiveMember: 'int64',
      EstimatedSalary: 'float64',
      Exited: 'int64'
    },
    target_column: 'Exited',
    dictionary: [
      { col: 'CreditScore', type: 'int64', desc: 'Điểm tín dụng FICO cá nhân của khách hàng', sample: '493, 714, 578...' },
      { col: 'Geography', type: 'str / object', desc: 'Quốc gia nơi khách hàng mở tài khoản (France, Germany, Spain)', sample: 'France, Germany' },
      { col: 'Gender', type: 'str / object', desc: 'Giới tính khách hàng (Male / Female)', sample: 'Male, Female' },
      { col: 'Age', type: 'int64', desc: 'Độ tuổi khách hàng', sample: '28, 38, 50...' },
      { col: 'Tenure', type: 'int64', desc: 'Số năm khách hàng đã gắn bó sử dụng dịch vụ tại ngân hàng', sample: '0, 3, 7, 8...' },
      { col: 'Balance', type: 'float64 (USD)', desc: 'Số dư tài khoản tiết kiệm / thanh toán hiện tại', sample: '134006.77, 0.0...' },
      { col: 'NumOfProducts', type: 'int64', desc: 'Số lượng sản phẩm hoặc gói tài chính khách hàng đang sử dụng', sample: '1, 2, 3, 4' },
      { col: 'HasCrCard', type: 'int64 (0 / 1)', desc: 'Khách hàng có sở hữu thẻ tín dụng ngân hàng hay không (1: Có, 0: Không)', sample: '1, 0' },
      { col: 'IsActiveMember', type: 'int64 (0 / 1)', desc: 'Khách hàng có phải là thành viên giao dịch tích cực không (1: Có, 0: Không)', sample: '1, 0' },
      { col: 'EstimatedSalary', type: 'float64 (USD)', desc: 'Mức thu nhập / lương ước tính hàng năm của khách hàng', sample: '89578.32, 177737.07...' },
      { col: 'Exited (Target)', type: 'int64 (0 / 1)', desc: 'Trạng thái khách hàng (1: Đã rời bỏ ngân hàng, 0: Tiếp tục ở lại)', sample: '0, 1' }
    ],
    train_preview: [
      { CreditScore: 493, Geography: 'France', Gender: 'Male', Age: 38, Tenure: 3, Balance: 134006.77, NumOfProducts: 1, HasCrCard: 1, IsActiveMember: 0, EstimatedSalary: 89578.32, Exited: 0 },
      { CreditScore: 714, Geography: 'Germany', Gender: 'Male', Age: 28, Tenure: 7, Balance: 77776.39, NumOfProducts: 1, HasCrCard: 1, IsActiveMember: 0, EstimatedSalary: 177737.07, Exited: 0 },
      { CreditScore: 578, Geography: 'Germany', Gender: 'Female', Age: 36, Tenure: 8, Balance: 129745.1, NumOfProducts: 1, HasCrCard: 1, IsActiveMember: 1, EstimatedSalary: 143683.75, Exited: 0 },
      { CreditScore: 528, Geography: 'Spain', Gender: 'Male', Age: 36, Tenure: 7, Balance: 0.0, NumOfProducts: 2, HasCrCard: 1, IsActiveMember: 0, EstimatedSalary: 60536.56, Exited: 0 },
      { CreditScore: 573, Geography: 'Spain', Gender: 'Male', Age: 50, Tenure: 0, Balance: 159304.07, NumOfProducts: 1, HasCrCard: 0, IsActiveMember: 1, EstimatedSalary: 155915.24, Exited: 1 }
    ],
    test_preview: [
      { CreditScore: 666, Geography: 'France', Gender: 'Female', Age: 34, Tenure: 9, Balance: 115897.12, NumOfProducts: 1, HasCrCard: 1, IsActiveMember: 1, EstimatedSalary: 25095.03 },
      { CreditScore: 709, Geography: 'France', Gender: 'Female', Age: 36, Tenure: 8, Balance: 0.0, NumOfProducts: 2, HasCrCard: 1, IsActiveMember: 1, EstimatedSalary: 69676.55 },
      { CreditScore: 652, Geography: 'Spain', Gender: 'Male', Age: 37, Tenure: 7, Balance: 0.0, NumOfProducts: 2, HasCrCard: 1, IsActiveMember: 0, EstimatedSalary: 68789.93 },
      { CreditScore: 706, Geography: 'Spain', Gender: 'Female', Age: 29, Tenure: 1, Balance: 209490.21, NumOfProducts: 1, HasCrCard: 1, IsActiveMember: 1, EstimatedSalary: 133267.69 },
      { CreditScore: 513, Geography: 'France', Gender: 'Female', Age: 37, Tenure: 6, Balance: 0.0, NumOfProducts: 2, HasCrCard: 1, IsActiveMember: 0, EstimatedSalary: 110142.34 }
    ],
    sub_preview: [
      { Exited: 0 },
      { Exited: 0 },
      { Exited: 0 },
      { Exited: 0 },
      { Exited: 0 }
    ]
  }
};
