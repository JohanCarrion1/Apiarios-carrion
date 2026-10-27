import { useNavigate, useParams, Navigate } from 'react-router-dom';
import ApiarySelector from './ApiarySelector';
import ApiaryDashboard from './ApiaryDashboard';

export default function ApiaryFlow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  if (id) {
    return <Navigate to={`/dashboard/${id}`} replace />;
  }

  return <ApiarySelector />;
}

