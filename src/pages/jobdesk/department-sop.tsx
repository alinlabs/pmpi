import { Navigate, useParams } from 'react-router';

export function DepartmentSopDetailPage() {
  const { slug } = useParams();
  const target = slug ? `/aturan-umum/${slug}` : '/aturan-umum';
  return <Navigate to={target} replace />;
}
